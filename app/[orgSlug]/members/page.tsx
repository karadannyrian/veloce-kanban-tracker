import type { Metadata } from "next";
import { MembersPanel } from "@/app/[orgSlug]/members/members-panel";
import { requirePageMembership } from "@/lib/auth-guard";
import { getMembers } from "@/lib/data";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Members" };

export default async function MembersPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const ctx = await requirePageMembership(orgSlug);
  const members = await getMembers(ctx.organization.id);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Members</h1>
        <p className="text-sm text-muted-foreground">
          {members.length} {members.length === 1 ? "person" : "people"} in {ctx.organization.name}
        </p>
      </div>
      <MembersPanel
        orgSlug={orgSlug}
        members={members}
        currentUserId={ctx.user.id}
        canManage={can(ctx.role, "member:manage")}
      />
    </div>
  );
}
