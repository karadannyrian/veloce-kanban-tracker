"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteOrgAction, updateOrgAction } from "@/actions/orgs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useServerAction } from "@/lib/use-server-action";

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
  const renameAction = useServerAction();
  const deleteAction = useServerAction();
  const [confirm, setConfirm] = useState("");

  function rename(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    renameAction.run(() => updateOrgAction({ orgSlug, name }), { success: "Workspace renamed.", errors: "toast" });
  }

  function destroy() {
    deleteAction.run(() => deleteOrgAction({ orgSlug, confirmSlug: confirm }), {
      success: "Workspace deleted.",
      errors: "toast",
      offlineMessage: "Couldn't reach the server. Workspace was not deleted.",
      onSuccess: () => {
        router.push("/");
        router.refresh();
      },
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
            <Button type="submit" disabled={renameAction.pending}>
              {renameAction.pending ? "Saving…" : "Save"}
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
            <Button variant="destructive" disabled={deleteAction.pending || confirm !== orgSlug} onClick={destroy}>
              {deleteAction.pending ? "Deleting…" : "Delete workspace"}
            </Button>
          </CardContent>
        ) : null}
      </Card>
    </div>
  );
}
