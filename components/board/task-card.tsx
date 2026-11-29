"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarIcon } from "lucide-react";
import { PriorityBadge } from "@/components/badges";
import { UserAvatar } from "@/components/user-avatar";
import { formatDueDate, isOverdue } from "@/lib/format";
import type { MemberDTO, TaskDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Presentational card — also rendered inside <DragOverlay>. */
export function TaskCardBody({
  task,
  assignee,
  overlay = false,
}: {
  task: TaskDTO;
  assignee: MemberDTO | undefined;
  overlay?: boolean;
}) {
  const overdue = task.dueDate !== null && task.status !== "DONE" && isOverdue(task.dueDate);
  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 rounded-lg border bg-card p-3 text-card-foreground shadow-sm",
        overlay && "rotate-1 cursor-grabbing shadow-lg",
      )}
    >
      <p className="text-sm leading-snug font-medium">{task.title}</p>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <PriorityBadge priority={task.priority} />
          {task.dueDate ? (
            <time
              dateTime={task.dueDate}
              className={cn("flex items-center gap-1 text-xs", overdue ? "font-medium text-destructive" : "text-muted-foreground")}
            >
              <CalendarIcon className="size-3" aria-hidden="true" />
              <span className="sr-only">{overdue ? "Overdue, due " : "Due "}</span>
              {formatDueDate(task.dueDate)}
            </time>
          ) : null}
        </div>
        {assignee ? (
          <UserAvatar name={assignee.name} image={assignee.image} className="size-6 text-[10px]" />
        ) : (
          <span className="size-6 shrink-0 rounded-full border border-dashed" title="Unassigned">
            <span className="sr-only">Unassigned</span>
          </span>
        )}
      </div>
    </div>
  );
}

export function SortableTaskCard({
  task,
  assignee,
  canDrag,
  onOpen,
}: {
  task: TaskDTO;
  assignee: MemberDTO | undefined;
  canDrag: boolean;
  onOpen: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: !canDrag,
  });

  return (
    // The <li> keeps valid list semantics; the focusable button-role element inside carries the dnd attributes.
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("list-none", isDragging && "opacity-40")}
    >
      <div
        {...attributes}
        {...listeners}
        onClick={() => onOpen(task.id)}
        onKeyDown={(event) => {
          listeners?.onKeyDown?.(event);
          // Space lifts (dnd-kit keyboard sensor); Enter opens details — except mid-drag.
          if (event.key === "Enter" && !isDragging) {
            event.preventDefault();
            onOpen(task.id);
          }
        }}
        className={cn(
          "rounded-lg outline-none transition-shadow hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/60",
          canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        )}
      >
        <TaskCardBody task={task} assignee={assignee} />
      </div>
    </li>
  );
}
