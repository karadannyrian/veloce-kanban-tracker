"use client";

import { ActivityIcon, LayoutDashboardIcon, SettingsIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function NavLinks({ orgSlug, onNavigate }: { orgSlug: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  const base = `/${orgSlug}`;
  const items = [
    { href: base, label: "Projects", icon: LayoutDashboardIcon, match: (p: string) => p === base || p.startsWith(`${base}/projects`) },
    { href: `${base}/activity`, label: "Activity", icon: ActivityIcon, match: (p: string) => p.startsWith(`${base}/activity`) },
    { href: `${base}/members`, label: "Members", icon: UsersIcon, match: (p: string) => p.startsWith(`${base}/members`) },
    { href: `${base}/settings`, label: "Settings", icon: SettingsIcon, match: (p: string) => p.startsWith(`${base}/settings`) },
  ];

  return (
    <nav aria-label="Workspace" className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon, match }) => {
        const active = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
              active && "bg-accent text-accent-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
