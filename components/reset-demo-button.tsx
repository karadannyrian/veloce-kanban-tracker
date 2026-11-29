"use client";

import { RotateCcwIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { resetDemoAction } from "@/actions/orgs";
import { Button } from "@/components/ui/button";
import { describeError } from "@/lib/errors";

/** Rendered only for demo users in demo workspaces; the server re-checks `isDemo`. */
export function ResetDemoButton({ orgSlug }: { orgSlug: string }) {
  const [pending, startTransition] = useTransition();

  function reset() {
    startTransition(async () => {
      try {
        const result = await resetDemoAction({ orgSlug });
        if (result.ok) toast.success(`Demo data restored — ${result.data.taskCount} tasks reseeded.`);
        else toast.error(describeError(result.error));
      } catch {
        toast.error("Couldn't reach the server. Demo data was not reset.");
      }
    });
  }

  return (
    <Button variant="outline" size="sm" onClick={reset} disabled={pending} aria-busy={pending}>
      <RotateCcwIcon className={pending ? "animate-spin" : undefined} aria-hidden="true" />
      {pending ? "Resetting…" : "Reset Demo Data"}
    </Button>
  );
}
