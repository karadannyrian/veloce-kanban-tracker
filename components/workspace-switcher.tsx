"use client";

import { CheckIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABEL } from "@/lib/constants";
import type { OrgSummary } from "@/lib/types";
import { initials } from "@/lib/utils";

export function WorkspaceSwitcher({ orgs, currentSlug }: { orgs: OrgSummary[]; currentSlug: string }) {
  const router = useRouter();
  const current = orgs.find((o) => o.slug === currentSlug);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Workspace: ${current?.name ?? "Select"}. Switch workspace`}
        className="flex w-full items-center gap-2 rounded-md border bg-background px-2 py-2 text-left text-sm shadow-xs outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground" aria-hidden="true">
          {initials(current?.name ?? "?")}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{current?.name ?? "Select workspace"}</span>
          {current ? <span className="block text-xs text-muted-foreground">{ROLE_LABEL[current.role]}</span> : null}
        </span>
        <ChevronsUpDownIcon className="size-4 shrink-0 opacity-60" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {orgs.map((org) => (
          <DropdownMenuItem key={org.id} onSelect={() => router.push(`/${org.slug}`)}>
            <span className="flex-1 truncate">{org.name}</span>
            {org.isDemo ? <Badge variant="outline">Demo</Badge> : null}
            {org.slug === currentSlug ? <CheckIcon aria-label="Current workspace" /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/new-workspace")}>
          <PlusIcon aria-hidden="true" /> Create workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
