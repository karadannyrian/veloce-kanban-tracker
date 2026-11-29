"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SortableTaskCard } from "@/components/board/task-card";
import { STATUS_LABEL, type TaskStatus } from "@/lib/constants";
import type { MemberDTO, TaskDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

export function BoardColumn({
  status,
  tasks,
  membersById,
  canDrag,
  canCreate,
  onOpen,
  onCreate,
}: {
  status: TaskStatus;
  tasks: TaskDTO[];
  membersById: Map<string, MemberDTO>;
  canDrag: boolean;
  canCreate: boolean;
  onOpen: (id: string) => void;
  onCreate: (status: TaskStatus) => void;
}) {
  // The column itself is a drop target so empty columns accept cards.
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const headingId = `col-${status}`;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "flex w-72 shrink-0 flex-col rounded-xl border bg-muted/30 p-2 transition-colors lg:w-auto lg:min-w-0 lg:flex-1",
        isOver && "bg-accent/60",
      )}
    >
      <header className="flex items-center justify-between px-1.5 pt-1 pb-2">
        <h2 id={headingId} className="flex items-center gap-2 text-sm font-semibold">
          {STATUS_LABEL[status]}
          <span
            className="rounded-full bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums"
            aria-label={`${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`}
          >
            {tasks.length}
          </span>
        </h2>
        {canCreate ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Add task to ${STATUS_LABEL[status]}`} onClick={() => onCreate(status)}>
            <PlusIcon aria-hidden="true" />
          </Button>
        ) : null}
      </header>

      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} aria-label={`${STATUS_LABEL[status]} tasks`} className="flex min-h-24 flex-1 flex-col gap-2 p-0.5">
          {tasks.map((task) => (
            <SortableTaskCard
              key={task.id}
              task={task}
              assignee={task.assigneeId ? membersById.get(task.assigneeId) : undefined}
              canDrag={canDrag}
              onOpen={onOpen}
            />
          ))}
          {tasks.length === 0 ? (
            <li className="list-none rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
              {canDrag ? "Drop tasks here" : "No tasks"}
            </li>
          ) : null}
        </ul>
      </SortableContext>
    </section>
  );
}
