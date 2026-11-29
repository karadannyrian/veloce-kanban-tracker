"use client";

import { ArchiveIcon, ArchiveRestoreIcon, MoreHorizontalIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createProjectAction, setProjectArchivedAction, updateProjectAction } from "@/actions/projects";
import { RoleGatedButton } from "@/components/role-gated-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { describeError } from "@/lib/errors";

function ProjectNameDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  initialName,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  submitLabel: string;
  initialName: string;
  onSubmit: (name: string) => Promise<string | null>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const name = String(new FormData(event.currentTarget).get("name") ?? "");
            setError(null);
            startTransition(async () => {
              const failure = await onSubmit(name);
              if (failure) setError(failure);
              else onOpenChange(false);
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="project-name">Project name</Label>
            <Input
              id="project-name"
              name="name"
              defaultValue={initialName}
              required
              minLength={2}
              maxLength={80}
              autoFocus
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "project-name-error" : undefined}
            />
            {error ? (
              <p id="project-name-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CreateProjectButton({ orgSlug, canCreate }: { orgSlug: string; canCreate: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <RoleGatedButton allowed={canCreate} reason="Only admins can create projects." onClick={() => setOpen(true)}>
        <PlusIcon aria-hidden="true" /> New project
      </RoleGatedButton>
      {canCreate ? (
        <ProjectNameDialog
          open={open}
          onOpenChange={setOpen}
          title="New project"
          description="Projects hold a Kanban board of tasks."
          submitLabel="Create project"
          initialName=""
          onSubmit={async (name) => {
            try {
              const result = await createProjectAction({ orgSlug, name });
              if (!result.ok) return describeError(result.error);
              toast.success("Project created.");
              router.push(`/${orgSlug}/projects/${result.data.id}`);
              return null;
            } catch {
              return "Couldn't reach the server. Please try again.";
            }
          }}
        />
      ) : null}
    </>
  );
}

/** Admin-only menu on a project card. Rendered only when the viewer is an admin. */
export function ProjectMenu({
  orgSlug,
  projectId,
  name,
  archived,
}: {
  orgSlug: string;
  projectId: string;
  name: string;
  archived: boolean;
}) {
  const [renaming, setRenaming] = useState(false);
  const [pending, startTransition] = useTransition();

  function toggleArchive() {
    startTransition(async () => {
      try {
        const result = await setProjectArchivedAction({ orgSlug, projectId, archived: !archived });
        if (result.ok) toast.success(archived ? "Project restored." : "Project archived.");
        else toast.error(describeError(result.error));
      } catch {
        toast.error("Couldn't reach the server. Please try again.");
      }
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`} disabled={pending}>
            <MoreHorizontalIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setRenaming(true)}>
            <PencilIcon aria-hidden="true" /> Rename
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={toggleArchive}>
            {archived ? <ArchiveRestoreIcon aria-hidden="true" /> : <ArchiveIcon aria-hidden="true" />}
            {archived ? "Restore" : "Archive"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ProjectNameDialog
        open={renaming}
        onOpenChange={setRenaming}
        title="Rename project"
        description="The new name appears everywhere, including the activity log."
        submitLabel="Save"
        initialName={name}
        onSubmit={async (next) => {
          try {
            const result = await updateProjectAction({ orgSlug, projectId, name: next });
            if (!result.ok) return describeError(result.error);
            toast.success("Project renamed.");
            return null;
          } catch {
            return "Couldn't reach the server. Please try again.";
          }
        }}
      />
    </>
  );
}
