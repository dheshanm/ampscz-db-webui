"use client";

import { ChevronRight } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Hint } from "@/components/hint";
import { useStoredFlag } from "@/components/use-stored-flag";
import { cn } from "@/lib/utils";

export const FOLDED_KEY = "form-summary-folded";

/** Frame of the summary above a form. Folding it is remembered, for all forms at once. */
export function FormSummary({
  text,
  inShort,
  actions,
  children,
}: {
  text: string;
  /** Shown instead of `text` while folded. */
  inShort: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [folded, setFolded] = useStoredFlag(FOLDED_KEY);
  const id = useId();
  return (
    <section aria-label="Summary" className="rounded-lg border">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <h2>
          <button
            type="button"
            aria-expanded={!folded}
            aria-controls={id}
            onClick={() => setFolded(!folded)}
            className="-ml-1 flex cursor-pointer items-center gap-1 rounded-sm text-sm font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronRight
              aria-hidden
              className={cn("size-3.5 text-muted-foreground transition-transform", !folded && "rotate-90")}
            />
            Summary
          </button>
        </h2>
        <p className="min-w-0 flex-1 basis-60 truncate text-xs text-muted-foreground">{folded ? inShort : text}</p>
        {actions}
      </div>
      <div id={id} hidden={folded} className="divide-y border-t">
        {children}
      </div>
    </section>
  );
}

/** A part of the summary, its name to the left. */
export function SummaryPart({
  title,
  hint,
  text,
  children,
}: {
  title: string;
  /** Explains the part, for readers who are new to the form. */
  hint?: ReactNode;
  text?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-x-4 gap-y-2 px-3 py-3 md:grid-cols-[9rem_minmax(0,1fr)]">
      <div>
        <h3 className="text-xs font-medium">{hint ? <Hint card={hint}>{title}</Hint> : title}</h3>
        {text && <p className="mt-0.5 text-[11px] text-muted-foreground">{text}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
