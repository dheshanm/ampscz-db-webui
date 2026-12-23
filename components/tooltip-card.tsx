"use client";

import type { ReactNode } from "react";
import { TooltipContent } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** Tooltip as a light card that follows the theme: tables and longer text are hard to read on black. */
export function TooltipCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <TooltipContent
      className="max-w-[min(32rem,calc(100vw-1rem))] rounded-lg border bg-popover p-0 text-xs text-popover-foreground shadow-lg"
      sideOffset={6}
      collisionPadding={8}
      showArrow={false}
    >
      {/* Single block child: TooltipContent is inline-flex. */}
      <div className={cn("max-h-(--radix-tooltip-content-available-height) overflow-auto p-3", className)}>{children}</div>
    </TooltipContent>
  );
}
