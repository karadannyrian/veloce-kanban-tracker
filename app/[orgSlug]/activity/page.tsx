import { HistoryIcon } from "lucide-react";
import type { Metadata } from "next";
import { ActivityFeed } from "@/app/[orgSlug]/activity/activity-feed";
import { EmptyState } from "@/components/empty-state";
import { requirePageMembership } from "@/lib/auth-guard";
import { getActivityPage } from "@/lib/data";

export const metadata: Metadata = { title: "Activity" };

export default async function ActivityPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const ctx = await requirePageMembership(orgSlug);
  const first = await getActivityPage(ctx.organization.id);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
        <p className="text-sm text-muted-foreground">Every change in {ctx.organization.name}, newest first.</p>
      </div>
      {first.items.length === 0 ? (
        <EmptyState icon={HistoryIcon} title="No activity yet" description="Changes to tasks, projects and members will show up here." />
      ) : (
        // key: a reset/revalidate delivers a fresh first page and must discard "load more" pages.
        <ActivityFeed key={first.items[0]?.id} orgSlug={orgSlug} initial={first} />
      )}
    </div>
  );
}
