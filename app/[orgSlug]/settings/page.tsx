import type { Metadata } from "next";
import { SettingsForms } from "@/app/[orgSlug]/settings/settings-forms";
import { requirePageMembership } from "@/lib/auth-guard";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const ctx = await requirePageMembership(orgSlug);
  const canManage = can(ctx.role, "org:manage");

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Workspace settings for {ctx.organization.name}.</p>
      </div>
      <SettingsForms
        orgSlug={orgSlug}
        orgName={ctx.organization.name}
        isDemo={ctx.organization.isDemo}
        canManage={canManage}
      />
    </div>
  );
}
