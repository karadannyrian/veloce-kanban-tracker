"use client";

import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import { describeError, type ActionError, type ActionResult } from "@/lib/errors";

const OFFLINE_MESSAGE = "Couldn't reach the server. Please try again.";

export interface RunOptions<T> {
  /** Toast shown when the action succeeds. */
  success?: string;
  /** Runs after success, with the action's typed result data. */
  onSuccess?: (data: T) => void;
  /** Runs after a failed result (not after a network failure). */
  onError?: (error: ActionError) => void;
  /** Where failures show: under the form (`inline`, default, returned as `error`) or as a toast. */
  errors?: "inline" | "toast";
  /** Message for a network failure (the call threw instead of returning a result). */
  offlineMessage?: string;
}

/**
 * The one place that knows how a form talks to a Server Action: pending state, the typed
 * `ActionResult` branch, error display and the "server unreachable" fallback. Components pass the
 * call and say what success and failure look like; they never re-implement the try/catch.
 *
 *   const { run, pending, error } = useServerAction();
 *   run(() => createOrgAction({ name }), { success: "Created.", onSuccess: (org) => router.push(`/${org.slug}`) });
 */
export function useServerAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(<T>(call: () => Promise<ActionResult<T>>, options: RunOptions<T> = {}) => {
    const fail = (message: string) => {
      if (options.errors === "toast") toast.error(message);
      else setError(message);
    };
    setError(null);
    startTransition(async () => {
      try {
        const result = await call();
        if (!result.ok) {
          fail(describeError(result.error));
          options.onError?.(result.error);
          return;
        }
        if (options.success) toast.success(options.success);
        options.onSuccess?.(result.data);
      } catch {
        fail(options.offlineMessage ?? OFFLINE_MESSAGE);
      }
    });
  }, []);

  return { run, pending, error };
}
