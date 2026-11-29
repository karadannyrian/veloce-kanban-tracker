"use client";

import { Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createOrgAction } from "@/actions/orgs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { describeError } from "@/lib/errors";

export function NewWorkspaceForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    setError(null);
    startTransition(async () => {
      try {
        const result = await createOrgAction({ name });
        if (!result.ok) {
          setError(describeError(result.error));
          return;
        }
        toast.success("Workspace created.");
        router.push(`/${result.data.slug}`);
      } catch {
        setError("Couldn't reach the server. Please try again.");
      }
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
