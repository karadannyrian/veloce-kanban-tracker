"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardCode,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragCancelEvent,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { ListTodoIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { moveTaskAction } from "@/actions/tasks";
import { BoardColumn } from "@/components/board/board-column";
import { BoardFilters } from "@/components/board/board-filters";
import { CreateTaskDialog } from "@/components/board/create-task-dialog";
import { TaskCardBody } from "@/components/board/task-card";
import { TaskSheet } from "@/components/board/task-sheet";
import { EmptyState } from "@/components/empty-state";
import { RoleGatedButton } from "@/components/role-gated-button";
import {
  applyMove,
  dragEnd,
  dragOver,
  findContainer,
  groupByStatus,
  sameLayout,
  targetFromDraft,
  toDraft,
  type Columns,
  type Draft,
  type MoveIntent,
} from "@/lib/board";
import { STATUS_LABEL, TASK_STATUSES, type Role, type TaskStatus } from "@/lib/constants";
import { describeError } from "@/lib/errors";
import { can, DENIAL_REASON } from "@/lib/permissions";
import type { MemberDTO, TaskDTO } from "@/lib/types";

export function Board({
  orgSlug,
  projectId,
  tasks,
  members,
  role,
  userId,
  archived,
  hasFilters,
}: {
  orgSlug: string;
  projectId: string;
  tasks: TaskDTO[];
  members: MemberDTO[];
  role: Role;
  userId: string;
  archived: boolean;
  hasFilters: boolean;
}) {
  const router = useRouter();
  const canWrite = can(role, "task:write");
  const canEdit = canWrite && !archived;

  // ── optimistic layer ──────────────────────────────────────────────────────
  // `tasks` is server truth. `useOptimistic` overlays the pending move on top of
  // it; when the Server Action settles, React drops the overlay. Success → the
  // revalidated `tasks` already contain the move (no flicker). Failure → the
  // overlay vanishes and the card snaps back (rollback), and we toast.
  const [optimisticTasks, applyOptimisticMove] = useOptimistic(tasks, applyMove);
  const [, startTransition] = useTransition();

  const base = useMemo(() => groupByStatus(optimisticTasks), [optimisticTasks]);
  const byId = useMemo(() => new Map(optimisticTasks.map((t) => [t.id, t])), [optimisticTasks]);
  const membersById = useMemo(() => new Map(members.map((m) => [m.userId, m])), [members]);

  // ── drag state ────────────────────────────────────────────────────────────
  // While a card is held we show a local `draft` (ids per column) so it can move
  // across columns live. It is cleared on drop and replaced by the optimistic layer.
  const [draft, setDraftState] = useState<Draft | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const initialRef = useRef<Draft | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createStatus, setCreateStatus] = useState<TaskStatus | null>(null);

  function setDraft(next: Draft | null) {
    draftRef.current = next;
    setDraftState(next);
  }

  const columns: Columns = useMemo(() => {
    if (!draft) return base;
    return Object.fromEntries(
      TASK_STATUSES.map((s) => [s, draft[s].map((id) => byId.get(id)).filter((t): t is TaskDTO => Boolean(t))]),
    ) as Columns;
  }, [draft, base, byId]);

  // Mouse: small distance so clicks still open the card. Touch: press-and-hold so scrolling still works.
  // Keyboard: Space lifts / drops, arrows move, Esc cancels (Enter is reserved for "open details").
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: {
        start: [KeyboardCode.Space],
        cancel: [KeyboardCode.Esc],
        end: [KeyboardCode.Space],
      },
    }),
  );
  const noSensors = useSensors();

  function commit(move: MoveIntent) {
    startTransition(async () => {
      applyOptimisticMove(move);
      try {
        const result = await moveTaskAction({ orgSlug, projectId, ...move });
        if (!result.ok) {
          toast.error(describeError(result.error));
          // Board was stale (someone else changed it) → pull fresh server state.
          if (result.error.code === "CONFLICT" || result.error.code === "NOT_FOUND") router.refresh();
        }
      } catch {
        toast.error("You appear to be offline — the move was reverted.");
      }
    });
  }

  function onDragStart({ active }: DragStartEvent) {
    const initial = toDraft(base);
    initialRef.current = initial;
    setDraft(initial);
    setActiveId(String(active.id));
  }

  function onDragOver({ active, over }: DragOverEvent) {
    const current = draftRef.current;
    if (!over || !current) return;
    const translated = active.rect.current.translated;
    const isBelowOver = Boolean(translated && translated.top > over.rect.top + over.rect.height / 2);
    const next = dragOver(current, String(active.id), String(over.id), isBelowOver);
    if (next !== current) setDraft(next);
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const current = draftRef.current;
    const initial = initialRef.current;
    let final = current;
    if (over && current) final = dragEnd(current, String(active.id), String(over.id));

    setDraft(null);
    setActiveId(null);
    initialRef.current = null;
    if (!final || !initial || sameLayout(initial, final)) return;

    const move = targetFromDraft(final, String(active.id));
    if (move) commit(move);
  }

  function onDragCancel(_event: DragCancelEvent) {
    setDraft(null);
    setActiveId(null);
    initialRef.current = null;
  }

  // Screen-reader narration, using task titles and column names instead of raw ids.
  const announcements: Announcements = {
    onDragStart({ active }) {
      const task = byId.get(String(active.id));
      const where = task
        ? `${STATUS_LABEL[task.status]}, position ${base[task.status].findIndex((t) => t.id === task.id) + 1} of ${base[task.status].length}`
        : "the board";
      return `Picked up ${task?.title ?? "task"} from ${where}. Use arrow keys to move it, space to drop, escape to cancel.`;
    },
    onDragOver({ active, over }) {
      const task = byId.get(String(active.id));
      const current = draftRef.current;
      if (!over || !current) return `${task?.title ?? "Task"} is not over a column.`;
      const column = findContainer(current, String(over.id));
      if (!column) return undefined;
      const position = current[column].indexOf(String(active.id)) + 1;
      return `${task?.title ?? "Task"} is over ${STATUS_LABEL[column]}, position ${Math.max(position, 1)} of ${current[column].length}.`;
    },
    onDragEnd({ active, over }) {
      const task = byId.get(String(active.id));
      const current = draftRef.current;
      const column = over && current ? findContainer(current, String(over.id)) : null;
      return column
        ? `Dropped ${task?.title ?? "task"} in ${STATUS_LABEL[column]}.`
        : `Dropped ${task?.title ?? "task"}.`;
    },
    onDragCancel({ active }) {
      return `Move cancelled. ${byId.get(String(active.id))?.title ?? "Task"} returned to its original position.`;
    },
  };

  const activeTask = activeId ? (byId.get(activeId) ?? null) : null;
  const selectedTask = selectedId ? (byId.get(selectedId) ?? null) : null;
  const isEmpty = tasks.length === 0 && !hasFilters;

  const newTaskButton = (
    <RoleGatedButton
      allowed={canEdit}
      reason={archived ? "This project is archived and read-only." : DENIAL_REASON["task:write"]}
      onClick={() => setCreateStatus("TODO")}
    >
      <PlusIcon aria-hidden="true" /> New task
    </RoleGatedButton>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BoardFilters members={members} />
        {newTaskButton}
      </div>

      {isEmpty ? (
        <EmptyState
          icon={ListTodoIcon}
          title="No tasks in this project yet"
          description={
            canEdit
              ? "Create your first task and drag it across the board as work progresses."
              : archived
                ? "This project is archived."
                : "Viewers have read-only access. Ask an admin or member to add tasks."
          }
        >
          {newTaskButton}
        </EmptyState>
      ) : (
        <DndContext
          // Stable id: dnd-kit's default is a global counter, which differs between SSR and the client (hydration mismatch).
          id={`board-${projectId}`}
          sensors={canEdit ? sensors : noSensors}
          collisionDetection={closestCorners}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
          accessibility={{
            announcements,
            screenReaderInstructions: {
              draggable:
                "To pick up a task, press space. Use the arrow keys to move it within or between columns. Press space again to drop it, or escape to cancel. Press enter to open task details.",
            },
          }}
        >
          <div className="flex min-h-0 flex-1 items-stretch gap-3 overflow-x-auto pb-2 lg:overflow-visible">
            {TASK_STATUSES.map((status) => (
              <BoardColumn
                key={status}
                status={status}
                tasks={columns[status]}
                membersById={membersById}
                canDrag={canEdit}
                canCreate={canEdit}
                onOpen={setSelectedId}
                onCreate={setCreateStatus}
              />
            ))}
          </div>
          <DragOverlay>
            {activeTask ? (
              <TaskCardBody
                task={activeTask}
                assignee={activeTask.assigneeId ? membersById.get(activeTask.assigneeId) : undefined}
                overlay
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      <TaskSheet
        orgSlug={orgSlug}
        task={selectedTask}
        members={members}
        role={role}
        userId={userId}
        archived={archived}
        onClose={() => setSelectedId(null)}
      />

      <CreateTaskDialog
        orgSlug={orgSlug}
        projectId={projectId}
        members={members}
        defaultStatus={createStatus ?? "TODO"}
        open={createStatus !== null}
        onOpenChange={(open) => !open && setCreateStatus(null)}
      />
    </div>
  );
}
