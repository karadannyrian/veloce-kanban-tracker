"use client";

import { Loader2Icon, PlayIcon } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import type { Role } from "@/lib/constants";

const ROLE_COPY: Record<Role, string> = {
  ADMIN: "Admin — full access",
  MEMBER: "Member — edit tasks",
  VIEWER: "Viewer — read-only",
};

function Submit({ role, primary }: { role: Role; primary?: boolean }) {
  const { pending } = useFormStatus();
  if (primary) {
    return (
      <Button type="submit" name="role" value={role} size="lg" disabled={pending} className="min-w-52">
        {pending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
        {pending ? "Preparing your sandbox…" : "Launch Live Demo"}
      </Button>
    );
  }
  return (
    <Button type="submit" name="role" value={role} variant="link" size="sm" disabled={pending} className="h-auto p-0 text-sm">
      {ROLE_COPY[role]}
    </Button>
  );
}

/**
 * Plain HTML form → POST /api/demo/launch (works without JS; 303 redirect into the sandbox).
 * The secondary links let a reviewer explore the app as each role to see RBAC in action.
 */
export function LaunchDemoForm() {
  return (
    <form action="/api/demo/launch" method="post" className="flex flex-col items-center gap-4">
      <Submit role="ADMIN" primary />
      <div className="flex flex-col items-center gap-1 text-sm text-muted-foreground">
        <span>Or explore as:</span>
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
          <Submit role="MEMBER" />
          <Submit role="VIEWER" />
        </div>
      </div>
    </form>
  );
}
