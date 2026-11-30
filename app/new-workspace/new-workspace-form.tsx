"use client";

import { Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { createOrgAction } from "@/actions/orgs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useServerAction } from "@/lib/use-server-action";

export function NewWorkspaceForm() {
  const router = useRouter();
  const { run, pending, error } = useServerAction();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    run(() => createOrgAction({ name }), {
      success: "Workspace created.",
      onSuccess: (org) => router.push(`/${org.slug}`),
    });
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle className="text-xl">Create a workspace</CardTitle>
        <CardDescription>A workspace holds your projects, tasks and team. You&apos;ll be its admin.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Workspace name</Label>
            <Input id="name" name="name" required minLength={2} maxLength={80} placeholder="Acme Inc." autoFocus aria-invalid={error ? true : undefined} aria-describedby={error ? "ws-error" : undefined} />
            {error ? (
              <p id="ws-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
            Create workspace
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
