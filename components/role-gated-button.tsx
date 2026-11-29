"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Role-aware CTA. When `allowed` is false the button is *disabled* (aria-disabled,
 * still focusable so keyboard users can reach the tooltip explaining why).
 * UI gating is a hint only — the server action is the real enforcement.
 */
export function RoleGatedButton({
  allowed,
  reason,
  onClick,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { allowed: boolean; reason: string }) {
  if (allowed) {
    return (
      <Button onClick={onClick} {...props}>
        {children}
      </Button>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button {...props} aria-disabled="true" onClick={(e) => e.preventDefault()}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}
