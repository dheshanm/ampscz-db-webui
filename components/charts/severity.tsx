import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * A rating from 0 to 6 as a number on a shade of one color. In both themes, neighbors are easy to tell apart and the
 * numbers have a contrast of at least 4.5:1 (see --viz-sev-* in globals.css).
 */
const SHADES: CSSProperties[] = [
  { color: "var(--muted-foreground)" },
  { background: "var(--viz-sev-1)" },
  { background: "var(--viz-sev-2)" },
  { background: "var(--viz-sev-3)" },
  { background: "var(--viz-sev-4)", color: "var(--background)" },
  { background: "var(--viz-sev-5)", color: "var(--background)" },
  { background: "var(--viz-sev-6)", color: "var(--background)" },
];

export const severityStyle = (value: number): CSSProperties => SHADES[value] ?? {};

/** `peak`: a higher rating in the time since the last visit. */
export function SeverityMark({ value, peak, className }: { value: number; peak?: number | null; className?: string }) {
  return (
    <span
      className={cn(
        "flex items-center justify-center gap-1 rounded-sm text-xs tabular-nums",
        value >= 3 && "font-semibold",
        className,
      )}
      style={severityStyle(value)}
    >
      {value}
      {peak != null && <span className="text-[10px] font-medium">max {peak}</span>}
    </span>
  );
}
