"use client";

import { Loader2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { activityPageAction } from "@/actions/queries";
import { ActivityItem } from "@/components/activity-item";
import { Button } from "@/components/ui/button";
import { describeError } from "@/lib/errors";
import type { ActivityDTO } from "@/lib/types";

interface Page {
  items: ActivityDTO[];
  nextCursor: string | null;
}

export function ActivityFeed({ orgSlug, initial }: { orgSlug: string; initial: Page }) {
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [pending, startTransition] = useTransition();

  function loadMore() {
    if (!cursor) return;
    startTransition(async () => {
      try {
        const result = await activityPageAction({ orgSlug, cursor });
        if (!result.ok) {
          toast.error(describeError(result.error));
          return;
        }
        setItems((prev) => {
          const seen = new Set(prev.map((i) => i.id));
          return [...prev, ...result.data.items.filter((i) => !seen.has(i.id))];
        });
        setCursor(result.data.nextCursor);
      } catch {
        toast.error("Couldn't load more activity. Check your connection.");
      }
    });
  }

  return (
    <section aria-label="Activity feed">
      <ol className="divide-y rounded-xl border bg-card px-4">
        {items.map((item) => (
          <ActivityItem key={item.id} item={item} />
        ))}
      </ol>
      <div className="flex justify-center pt-4" aria-live="polite">
        {cursor ? (
          <Button variant="outline" onClick={loadMore} disabled={pending}>
            {pending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
            {pending ? "Loading…" : "Load more"}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">You&apos;ve reached the beginning.</p>
        )}
      </div>
    </section>
  );
}
