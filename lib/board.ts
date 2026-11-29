import { POSITION_STEP, TASK_STATUSES, type TaskStatus } from "@/lib/constants";
import { calculatePosition, insertAfter, needsRebalance, rebalance } from "@/lib/fractional-index";
import type { TaskDTO } from "@/lib/types";

/**
 * Pure board logic (no React, no dnd-kit runtime) so it can be unit-tested.
 *
 * Two representations are used:
 *  - `Columns`: task objects grouped + sorted per status (what is rendered)
 *  - `Draft`:   just ids per status (what drag-over/drag-end mutate while a card is held)
 */

export type Columns = Record<TaskStatus, TaskDTO[]>;
export type Draft = Record<TaskStatus, string[]>;

export interface MoveIntent {
  taskId: string;
  toStatus: TaskStatus;
  /** Card directly above the dropped card in the destination column (null = top). */
  prevId: string | null;
  /** Card directly below the dropped card in the destination column (null = bottom). */
  nextId: string | null;
}

const byPosition = (a: TaskDTO, b: TaskDTO) => a.position - b.position || a.id.localeCompare(b.id);

/** Same semantics as dnd-kit's `arrayMove`; inlined to keep this module dependency-free. */
function arrayMove<T>(items: readonly T[], from: number, to: number): T[] {
  const next = items.slice();
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}

export function groupByStatus(tasks: readonly TaskDTO[]): Columns {
  const columns = Object.fromEntries(TASK_STATUSES.map((s) => [s, [] as TaskDTO[]])) as Columns;
  for (const task of tasks) columns[task.status].push(task);
  for (const status of TASK_STATUSES) columns[status].sort(byPosition);
  return columns;
}

export function toDraft(columns: Columns): Draft {
  return Object.fromEntries(TASK_STATUSES.map((s) => [s, columns[s].map((t) => t.id)])) as Draft;
}

export function isStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && (TASK_STATUSES as readonly string[]).includes(value);
}

/** Column that currently holds `id` — or `id` itself when it is a column id. */
export function findContainer(draft: Draft, id: string): TaskStatus | null {
  if (isStatus(id)) return id;
  return TASK_STATUSES.find((s) => draft[s].includes(id)) ?? null;
}

/**
 * Live cross-column movement while dragging (dnd-kit "multiple containers" pattern).
 * Same-column reordering is handled by the sortable strategy and committed on drop.
 */
export function dragOver(draft: Draft, activeId: string, overId: string, isBelowOver: boolean): Draft {
  const from = findContainer(draft, activeId);
  const to = findContainer(draft, overId);
  if (!from || !to || from === to) return draft;

  const target = draft[to];
  const overIndex = isStatus(overId) ? -1 : target.indexOf(overId);
  const index = overIndex === -1 ? target.length : overIndex + (isBelowOver ? 1 : 0);

  return {
    ...draft,
    [from]: draft[from].filter((id) => id !== activeId),
    [to]: [...target.slice(0, index), activeId, ...target.slice(index)],
  };
}

/** Final reorder on drop (same-column) — cross-column was already applied by `dragOver`. */
export function dragEnd(draft: Draft, activeId: string, overId: string): Draft {
  const from = findContainer(draft, activeId);
  const to = findContainer(draft, overId);
  if (!from || !to || from !== to || isStatus(overId)) return draft;

  const oldIndex = draft[from].indexOf(activeId);
  const newIndex = draft[to].indexOf(overId);
  if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return draft;
  return { ...draft, [from]: arrayMove(draft[from], oldIndex, newIndex) };
}

export function sameLayout(a: Draft, b: Draft): boolean {
  return TASK_STATUSES.every((s) => a[s].length === b[s].length && a[s].every((id, i) => id === b[s][i]));
}

/** Translates the final layout into the payload the server action expects. */
export function targetFromDraft(draft: Draft, taskId: string): MoveIntent | null {
  const toStatus = findContainer(draft, taskId);
  if (!toStatus) return null;
  const column = draft[toStatus];
  const index = column.indexOf(taskId);
  if (index === -1) return null;
  return { taskId, toStatus, prevId: column[index - 1] ?? null, nextId: column[index + 1] ?? null };
}

/**
 * Optimistic reducer for `useOptimistic`. Mirrors the server's position math
 * (midpoint between neighbours) so the card lands exactly where the server
 * will put it; on rejection React simply discards this layer = rollback.
 */
export function applyMove(tasks: readonly TaskDTO[], move: MoveIntent): TaskDTO[] {
  const moving = tasks.find((t) => t.id === move.taskId);
  if (!moving) return tasks.slice();

  const destination = tasks.filter((t) => t.status === move.toStatus && t.id !== move.taskId).sort(byPosition);
  const prev = move.prevId ? destination.find((t) => t.id === move.prevId) : undefined;
  const next = move.nextId ? destination.find((t) => t.id === move.nextId) : undefined;

  let renumbered: Map<string, number> | null = null;
  let position: number;
  if (!prev && !next) {
    position = (destination.at(-1)?.position ?? 0) + POSITION_STEP;
  } else if (needsRebalance(prev?.position ?? null, next?.position ?? null)) {
    renumbered = rebalance(insertAfter(destination.map((t) => t.id), move.taskId, prev?.id ?? null));
    position = renumbered.get(move.taskId) ?? POSITION_STEP;
  } else {
    position = calculatePosition(prev?.position ?? null, next?.position ?? null);
  }

  return tasks.map((t) => {
    if (t.id === move.taskId) return { ...t, status: move.toStatus, position };
    const renumber = renumbered?.get(t.id);
    return renumber !== undefined && t.status === move.toStatus ? { ...t, position: renumber } : t;
  });
}
