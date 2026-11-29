"use client";

import { Loader2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createTaskAction } from "@/actions/tasks";
import { AssigneeField, PriorityField, StatusField } from "@/components/board/task-fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TaskPriority, TaskStatus } from "@/lib/constants";
import { describeError } from "@/lib/errors";
import type { MemberDTO } from "@/lib/types";

export function CreateTaskDialog({
  orgSlug,
  projectId,
  members,
  defaultStatus,
  open,
  onOpenChange,
}: {
  orgSlug: string;
  projectId: string;
  members: MemberDTO[];
  defaultStatus: TaskStatus;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Inner form remounts per open → fields reset to defaults without effects. */}
        {open ? (
          <CreateTaskForm
            orgSlug={orgSlug}
            projectId={projectId}
            members={members}
            defaultStatus={defaultStatus}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CreateTaskForm({
  orgSlug,
  projectId,
  members,
  defaultStatus,
  onDone,
}: {
  orgSlug: string;
  projectId: string;
  members: MemberDTO[];
  defaultStatus: TaskStatus;
  onDone: () => void;
}) {
  const [status, setStatus] = useState<TaskStatus>(defaultStatus);
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const description = String(form.get("description") ?? "").trim();
    const dueDate = String(form.get("dueDate") ?? "");
    setError(null);
    startTransition(async () => {
      try {
        const result = await createTaskAction({
          orgSlug,
          projectId,
          title: String(form.get("title") ?? ""),
          description: description || null,
          status,
          priority,
          assigneeId,
          dueDate: dueDate || null,
        });
        if (!result.ok) {
          setError(describeError(result.error));
          return;
        }
        toast.success("Task created.");
        onDone();
      } catch {
        setError("Couldn't reach the server. Please try again.");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>New task</DialogTitle>
        <DialogDescription>Add a task to this project&apos;s board.</DialogDescription>
      </DialogHeader>

      <div className="space-y-2">
        <Label htmlFor="new-title">Title</Label>
        <Input id="new-title" name="title" required maxLength={200} autoFocus />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatusField id="new-status" value={status} onChange={setStatus} />
        <PriorityField id="new-priority" value={priority} onChange={setPriority} />
        <AssigneeField id="new-assignee" value={assigneeId} onChange={setAssigneeId} members={members} />
        <div className="space-y-2">
          <Label htmlFor="new-due">Due date</Label>
          <Input id="new-due" name="dueDate" type="date" />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="new-description">Description (Markdown)</Label>
        <Textarea id="new-description" name="description" maxLength={10_000} placeholder="Supports **bold**, lists, `code`…" />
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
          Create task
        </Button>
      </DialogFooter>
    </form>
  );
}
