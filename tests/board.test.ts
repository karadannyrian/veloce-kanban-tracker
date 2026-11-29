import { describe, expect, it } from "vitest";
import {
  applyMove,
  dragEnd,
  dragOver,
  findContainer,
  groupByStatus,
  sameLayout,
  targetFromDraft,
  toDraft,
} from "@/lib/board";
import type { TaskStatus } from "@/lib/constants";
import type { TaskDTO } from "@/lib/types";

const task = (id: string, status: TaskStatus, position: number): TaskDTO => ({
  id,
  projectId: "p1",
  title: `Task ${id}`,
  description: null,
  status,
  priority: "MEDIUM",
  position,
  assigneeId: null,
  dueDate: null,
  createdById: "u1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});

const fixture = () => [
  task("a", "TODO", 1000),
  task("b", "TODO", 2000),
  task("c", "TODO", 3000),
  task("d", "IN_PROGRESS", 1000),
  task("e", "IN_PROGRESS", 2000),
  task("f", "DONE", 1000),
];

const ids = (tasks: TaskDTO[], status: TaskStatus) =>
  groupByStatus(tasks)[status].map((t) => t.id);

describe("groupByStatus", () => {
  it("groups by status and orders by position (ties broken by id)", () => {
    const grouped = groupByStatus([task("z", "TODO", 5), task("y", "TODO", 1), task("x", "TODO", 1), task("w", "DONE", 9)]);
    expect(grouped.TODO.map((t) => t.id)).toEqual(["x", "y", "z"]);
    expect(grouped.DONE.map((t) => t.id)).toEqual(["w"]);
    expect(grouped.IN_PROGRESS).toEqual([]);
    expect(grouped.IN_REVIEW).toEqual([]);
  });
});

describe("applyMove (the optimistic reducer)", () => {
  it("moves a card to another column between two neighbours using the midpoint", () => {
    const next = applyMove(fixture(), { taskId: "a", toStatus: "IN_PROGRESS", prevId: "d", nextId: "e" });
    expect(ids(next, "TODO")).toEqual(["b", "c"]);
    expect(ids(next, "IN_PROGRESS")).toEqual(["d", "a", "e"]);
    expect(next.find((t) => t.id === "a")?.position).toBe(1500);
  });

  it("drops into an empty column after the last position + one step", () => {
    const next = applyMove(fixture(), { taskId: "a", toStatus: "IN_REVIEW", prevId: null, nextId: null });
    expect(ids(next, "IN_REVIEW")).toEqual(["a"]);
    expect(next.find((t) => t.id === "a")?.position).toBe(1000);
  });

  it("appends to the bottom of a column", () => {
    const next = applyMove(fixture(), { taskId: "a", toStatus: "IN_PROGRESS", prevId: "e", nextId: null });
    expect(ids(next, "IN_PROGRESS")).toEqual(["d", "e", "a"]);
  });

  it("places at the very top when there is no previous neighbour", () => {
    const next = applyMove(fixture(), { taskId: "c", toStatus: "TODO", prevId: null, nextId: "a" });
    expect(ids(next, "TODO")).toEqual(["c", "a", "b"]);
  });

  it("reorders inside the same column", () => {
    const next = applyMove(fixture(), { taskId: "a", toStatus: "TODO", prevId: "b", nextId: "c" });
    expect(ids(next, "TODO")).toEqual(["b", "a", "c"]);
  });

  it("renumbers the destination column when the gap is exhausted, keeping the order correct", () => {
    const crowded = [task("p", "TODO", 1000), task("q", "TODO", 1000 + 1e-9), task("m", "DONE", 1000)];
    const next = applyMove(crowded, { taskId: "m", toStatus: "TODO", prevId: "p", nextId: "q" });
    expect(ids(next, "TODO")).toEqual(["p", "m", "q"]);
    const positions = groupByStatus(next).TODO.map((t) => t.position);
    expect(new Set(positions).size).toBe(3);
  });

  it("never mutates its input and ignores unknown task ids", () => {
    const input = fixture();
    const snapshot = JSON.stringify(input);
    applyMove(input, { taskId: "a", toStatus: "DONE", prevId: null, nextId: "f" });
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(applyMove(input, { taskId: "nope", toStatus: "DONE", prevId: null, nextId: null })).toEqual(input);
  });
});

describe("drag draft helpers", () => {
  const draft = () => toDraft(groupByStatus(fixture()));

  it("findContainer resolves cards and column ids", () => {
    expect(findContainer(draft(), "d")).toBe("IN_PROGRESS");
    expect(findContainer(draft(), "DONE")).toBe("DONE");
    expect(findContainer(draft(), "ghost")).toBeNull();
  });

  it("dragOver moves a card into another column before / after the hovered card", () => {
    const before = dragOver(draft(), "a", "e", false);
    expect(before.IN_PROGRESS).toEqual(["d", "a", "e"]);
    expect(before.TODO).toEqual(["b", "c"]);

    const after = dragOver(draft(), "a", "e", true);
    expect(after.IN_PROGRESS).toEqual(["d", "e", "a"]);
  });

  it("dragOver onto an (empty) column id appends", () => {
    expect(dragOver(draft(), "a", "IN_REVIEW", false).IN_REVIEW).toEqual(["a"]);
  });

  it("dragOver within the same column is a no-op (sortable handles it)", () => {
    const d = draft();
    expect(dragOver(d, "a", "b", true)).toBe(d);
  });

  it("dragEnd reorders within a column", () => {
    expect(dragEnd(draft(), "a", "c").TODO).toEqual(["b", "c", "a"]);
    expect(dragEnd(draft(), "c", "a").TODO).toEqual(["c", "a", "b"]);
  });

  it("sameLayout detects a no-op drop", () => {
    expect(sameLayout(draft(), draft())).toBe(true);
    expect(sameLayout(draft(), dragEnd(draft(), "a", "c"))).toBe(false);
  });

  it("targetFromDraft reports the neighbours the server needs", () => {
    const moved = dragOver(draft(), "a", "e", false); // IN_PROGRESS: d, a, e
    expect(targetFromDraft(moved, "a")).toEqual({ taskId: "a", toStatus: "IN_PROGRESS", prevId: "d", nextId: "e" });

    const toEmpty = dragOver(draft(), "a", "IN_REVIEW", false);
    expect(targetFromDraft(toEmpty, "a")).toEqual({ taskId: "a", toStatus: "IN_REVIEW", prevId: null, nextId: null });

    expect(targetFromDraft(draft(), "ghost")).toBeNull();
  });

  it("an optimistic move and the draft agree on the final order", () => {
    const moved = dragOver(draft(), "b", "d", true); // after d in IN_PROGRESS
    const move = targetFromDraft(moved, "b");
    expect(move).not.toBeNull();
    if (!move) return;
    const next = applyMove(fixture(), move);
    expect(ids(next, "IN_PROGRESS")).toEqual(moved.IN_PROGRESS);
  });
});
