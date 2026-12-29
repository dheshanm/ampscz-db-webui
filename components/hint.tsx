"use client";

import type { ReactNode } from "react";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** A term with an explanation. The dotted line says that there is one. */
export function Hint({ card, className, children }: { card: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className={cn(
            "cursor-help rounded-sm underline decoration-muted-foreground/60 decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
            className,
          )}
        >
          {children}
        </span>
      </TooltipTrigger>
      <TooltipCard className="max-w-96 space-y-1.5">{card}</TooltipCard>
    </Tooltip>
  );
}
