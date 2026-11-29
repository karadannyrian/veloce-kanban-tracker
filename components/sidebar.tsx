import Link from "next/link";
import { ZapIcon } from "lucide-react";
import { NavLinks } from "@/components/nav-links";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import type { OrgSummary } from "@/lib/types";

/** Shared by the desktop rail and the mobile sheet. */
export function SidebarContent({
  orgs,
  currentSlug,
  onNavigate,
}: {
  orgs: OrgSummary[];
  currentSlug: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col gap-5 p-3">
      <Link href={`/${currentSlug}`} className="flex items-center gap-2 px-1.5 pt-1 font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 rounded-md">
        <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground" aria-hidden="true">
          <ZapIcon className="size-4" />
        </span>
        Veloce
      </Link>
      <WorkspaceSwitcher orgs={orgs} currentSlug={currentSlug} />
      <NavLinks orgSlug={currentSlug} onNavigate={onNavigate} />
    </div>
  );
}

export function Sidebar(props: { orgs: OrgSummary[]; currentSlug: string }) {
  return (
    <aside aria-label="Sidebar" className="hidden w-60 shrink-0 border-r bg-muted/40 md:block">
      <div className="sticky top-0 h-dvh overflow-y-auto">
        <SidebarContent {...props} />
      </div>
    </aside>
  );
}
