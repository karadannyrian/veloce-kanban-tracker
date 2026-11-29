import { Header } from "@/components/header";
import { Sidebar } from "@/components/sidebar";
import { requirePageMembership } from "@/lib/auth-guard";
import { getUserOrganizations } from "@/lib/data";

export default async function OrgLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  // 401 → /sign-in, not-a-member (or no such org) → 404. Pages re-check on their own:
  // layouts are not re-run on client-side navigation, so they can't be the security boundary.
  const ctx = await requirePageMembership(orgSlug);
  const orgs = await getUserOrganizations(ctx.user.id);

  return (
    <div className="flex min-h-dvh">
      <Sidebar orgs={orgs} currentSlug={ctx.organization.slug} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header ctx={ctx} orgs={orgs} />
        <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col p-4 outline-none sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
