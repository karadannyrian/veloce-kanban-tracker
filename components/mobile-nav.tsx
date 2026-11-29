"use client";

import { MenuIcon } from "lucide-react";
import { useState } from "react";
import { SidebarContent } from "@/components/sidebar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { OrgSummary } from "@/lib/types";

export function MobileNav({ orgs, currentSlug }: { orgs: OrgSummary[]; currentSlug: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation">
          <MenuIcon className="size-5" aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 bg-muted sm:max-w-xs">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <SheetDescription className="sr-only">Switch workspace or go to another section.</SheetDescription>
        <SidebarContent orgs={orgs} currentSlug={currentSlug} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
