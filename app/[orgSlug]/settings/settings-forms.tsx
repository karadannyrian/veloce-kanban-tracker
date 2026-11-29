"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteOrgAction, updateOrgAction } from "@/actions/orgs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { describeError } from "@/lib/errors";

export function SettingsForms({
  orgSlug,
  orgName,
  isDemo,
  canManage,
}: {
  orgSlug: string;
  orgName: string;
  isDemo: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [renaming, startRename] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [confirm, setConfirm] = useState("");

  function rename(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    startRename(async () => {
      try {
        const result = await updateOrgAction({ orgSlug, name });
        if (result.ok) toast.success("Workspace renamed.");
        else toast.error(describeError(result.error));
      } catch {
        toast.error("Couldn't reach the server. Please try again.");
      }
    });
  }

  function destroy() {
    startDelete(async () => {
      try {
        const result = await deleteOrgAction({ orgSlug, confirmSlug: confirm });
        if (!result.ok) {
          toast.error(describeError(result.error));
          return;
        }
        toast.success("Workspace deleted.");
        router.push("/");
        router.refresh();
      } catch {
        toast.error("Couldn't reach the server. Workspace was not deleted.");
      }
    });
  }

  if (!canManage) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
        Only admins can change workspace settings.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">General</CardTitle>
          <CardDescription>The workspace URL stays the same when you rename it.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={rename} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-2">
              <Label htmlFor="org-name">Workspace name</Label>
              <Input id="org-name" name="name" defaultValue={orgName} required minLength={2} maxLength={80} />
            </div>
            <Button type="submit" disabled={renaming}>
              {renaming ? "Saving…" : "Save"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-base text-destructive">Danger zone</CardTitle>
          <CardDescription>
            {isDemo
              ? "Demo workspaces can't be deleted. Use “Reset Demo Data” in the header instead."
              : "Deleting a workspace permanently removes its projects, tasks and activity."}
          </CardDescription>
        </CardHeader>
        {!isDemo ? (
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="confirm-slug">
                Type <code className="rounded bg-muted px-1 font-mono text-xs">{orgSlug}</code> to confirm
              </Label>
              <Input id="confirm-slug" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
            </div>
            <Button variant="destructive" disabled={deleting || confirm !== orgSlug} onClick={destroy}>
              {deleting ? "Deleting…" : "Delete workspace"}
            </Button>
          </CardContent>
        ) : null}
      </Card>
    </div>
  );
}
