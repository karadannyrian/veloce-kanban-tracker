"use client";

import { Loader2Icon, Trash2Icon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";
import { deleteTaskAction, updateTaskAction } from "@/actions/tasks";
import { taskHistoryAction } from "@/actions/queries";
import { ActivityItem } from "@/components/activity-item";
import { AssigneeField, PriorityField, StatusField } from "@/components/board/task-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { Role } from "@/lib/constants";
import { describeError } from "@/lib/errors";
import { formatRelative } from "@/lib/format";
import { can, canDeleteTask } from "@/lib/permissions";
import type { ActivityDTO, MemberDTO, TaskDTO } from "@/lib/types";
import type { UpdateTaskInput } from "@/lib/zod/schemas";
import { cn } from "@/lib/utils";

export function TaskSheet({
  orgSlug,
  task,
  members,
  role,
  userId,
  archived,
  onClose,
}: {
  orgSlug: string;
  task: TaskDTO | null;
  members: MemberDTO[];
  role: Role;
  userId: string;
  archived: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={task !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent>
        {task ? (
          // Remounts when the server copy changes so fields always reflect saved data.
          <TaskEditor
            key={`${task.id}:${task.updatedAt}`}
            orgSlug={orgSlug}
            task={task}
            members={members}
            canEdit={can(role, "task:write") && !archived}
            canDelete={!archived && canDeleteTask(role, task, userId)}
            archived={archived}
            onClose={onClose}
          />
        ) : (
          <SheetHeader>
            <SheetTitle className="sr-only">Task details</SheetTitle>
            <SheetDescription className="sr-only">Closing task details.</SheetDescription>
          </SheetHeader>
        )}
      </SheetContent>
    </Sheet>
  );
}

function TaskEditor({
  orgSlug,
  task,
  members,
  canEdit,
  canDelete,
  archived,
  onClose,
}: {
  orgSlug: string;
  task: TaskDTO;
  members: MemberDTO[];
  canEdit: boolean;
  canDelete: boolean;
  archived: boolean;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [status, setStatus] = useState(task.status);
  const [priority, setPriority] = useState(task.priority);
  const [assigneeId, setAssigneeId] = useState(task.assigneeId);
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [preview, setPreview] = useState(!canEdit);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, startSave] = useTransition();
  const [deleting, startDelete] = useTransition();

  const [history, setHistory] = useState<ActivityDTO[] | null>(null);
  const [historyError, setHistoryError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    taskHistoryAction({ orgSlug, taskId: task.id })
      .then((result) => {
        if (cancelled) return;
        if (result.ok) setHistory(result.data.items);
        else setHistoryError(true);
      })
      .catch(() => !cancelled && setHistoryError(true));
    return () => {
      cancelled = true;
    };
  }, [orgSlug, task.id]);

  const trimmedDescription = description.trim() || null;
  const nextDue = dueDate || null;
  const dirty =
    title.trim() !== task.title ||
    trimmedDescription !== task.description ||
    status !== task.status ||
    priority !== task.priority ||
    assigneeId !== task.assigneeId ||
    nextDue !== task.dueDate;

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (!dirty) return;

    // Send only what changed (the schema rejects an empty patch).
    const patch: UpdateTaskInput = { orgSlug, taskId: task.id };
    if (title.trim() !== task.title) patch.title = title;
    if (trimmedDescription !== task.description) patch.description = trimmedDescription;
    if (status !== task.status) patch.status = status;
    if (priority !== task.priority) patch.priority = priority;
    if (assigneeId !== task.assigneeId) patch.assigneeId = assigneeId;
    if (nextDue !== task.dueDate) patch.dueDate = nextDue;

    setError(null);
    startSave(async () => {
      try {
        const result = await updateTaskAction(patch);
        if (result.ok) toast.success("Task saved.");
        else setError(describeError(result.error));
      } catch {
        setError("Couldn't reach the server. Your changes were not saved.");
      }
    });
  }

  function remove() {
    startDelete(async () => {
      try {
        const result = await deleteTaskAction({ orgSlug, taskId: task.id });
        if (!result.ok) {
          toast.error(describeError(result.error));
          setConfirmDelete(false);
          return;
        }
        toast.success("Task deleted.");
        onClose();
      } catch {
        toast.error("Couldn't reach the server. The task was not deleted.");
        setConfirmDelete(false);
      }
    });
  }

  return (
    <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
      <SheetHeader>
        <SheetTitle>{canEdit ? "Edit task" : "Task details"}</SheetTitle>
        <SheetDescription>
          Updated {formatRelative(task.updatedAt)}
          {archived ? " · Project is archived (read-only)" : !canEdit ? " · You have read-only access" : ""}
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-5 overflow-y-auto px-5 pb-5">
        <div className="space-y-2">
          <Label htmlFor="task-title">Title</Label>
          <Input
            id="task-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={200}
            readOnly={!canEdit}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <StatusField id="task-status" value={status} onChange={setStatus} disabled={!canEdit} />
          <PriorityField id="task-priority" value={priority} onChange={setPriority} disabled={!canEdit} />
          <AssigneeField id="task-assignee" value={assigneeId} onChange={setAssigneeId} members={members} disabled={!canEdit} />
          <div className="space-y-2">
            <Label htmlFor="task-due">Due date</Label>
            <Input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} disabled={!canEdit} />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="task-description">Description</Label>
            {canEdit ? (
              <div className="flex rounded-md border p-0.5 text-xs" role="group" aria-label="Description mode">
                {(["Write", "Preview"] as const).map((mode) => {
                  const active = (mode === "Preview") === preview;
                  return (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPreview(mode === "Preview")}
                      className={cn(
                        "rounded-sm px-2 py-1 font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                        active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
          {preview ? (
            <div className="md min-h-24 rounded-md border bg-muted/20 p-3 text-sm" aria-label="Rendered description" role="region">
              {trimmedDescription ? (
                <ReactMarkdown
                  components={{
                    a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer nofollow" />,
                  }}
                >
                  {description}
                </ReactMarkdown>
              ) : (
                <p className="text-muted-foreground">No description.</p>
              )}
            </div>
          ) : (
            <Textarea
              id="task-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={10_000}
              rows={8}
              placeholder="Supports Markdown — **bold**, lists, `code`, links…"
            />
          )}
        </div>

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <section aria-labelledby="task-history" className="space-y-1 border-t pt-4">
          <h3 id="task-history" className="text-sm font-semibold">
            History
          </h3>
          {historyError ? (
            <p className="text-sm text-muted-foreground">Couldn&apos;t load history.</p>
          ) : history === null ? (
            <p className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" aria-hidden="true" /> Loading history…
            </p>
          ) : history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recorded changes.</p>
          ) : (
            <ol className="divide-y">
              {history.map((item) => (
                <ActivityItem key={item.id} item={item} compact />
              ))}
            </ol>
          )}
        </section>
      </div>

      {canEdit || canDelete ? (
        <div className="flex items-center justify-between gap-2 border-t p-4">
          {canDelete ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <Button type="button" variant="destructive" size="sm" onClick={remove} disabled={deleting}>
                  {deleting ? "Deleting…" : "Confirm delete"}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
                <Trash2Icon aria-hidden="true" /> Delete
              </Button>
            )
          ) : (
            <span />
          )}
          {canEdit ? (
            <Button type="submit" disabled={!dirty || saving}>
              {saving ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
              Save changes
            </Button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
