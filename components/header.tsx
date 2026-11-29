import { Badge } from "@/components/ui/badge";
import { MobileNav } from "@/components/mobile-nav";
import { ResetDemoButton } from "@/components/reset-demo-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import type { OrgContext } from "@/lib/auth-guard";
import type { OrgSummary } from "@/lib/types";
import { displayName } from "@/lib/utils";

export function Header({ ctx, orgs }: { ctx: OrgContext; orgs: OrgSummary[] }) {
  const name = displayName(ctx.user);
  const showReset = ctx.user.isDemo && ctx.organization.isDemo;

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 sm:px-5">
      <MobileNav orgs={orgs} currentSlug={ctx.organization.slug} />
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-medium md:hidden">{ctx.organization.name}</span>
        {ctx.user.isDemo ? (
          <Badge variant="secondary" className="hidden sm:inline-flex">
            Live demo sandbox
          </Badge>
        ) : null}
      </div>
      {showReset ? <ResetDemoButton orgSlug={ctx.organization.slug} /> : null}
      <ThemeToggle />
      <UserMenu name={name} email={ctx.user.email} />
    </header>
  );
}
