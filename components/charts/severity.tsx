import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * A rating from 0 to 6 as a number on a shade of one color. The steps are uneven on purpose: 3 (attenuated) and 6
 * (psychotic) begin a new range. Both themes keep the numbers at a contrast of at least 4.5:1.
 */
const SHADES: CSSProperties[] = [
  { color: "var(--muted-foreground)" },
  { background: "color-mix(in oklab, var(--viz-1) 7%, transparent)" },
  { background: "color-mix(in oklab, var(--viz-1) 15%, transparent)" },
  { background: "var(--viz-ord-1)" },
  { background: "var(--viz-ord-2)" },
  { background: "var(--viz-ord-4)", color: "var(--viz-surface)" },
  { background: "var(--viz-ord-7)", color: "var(--viz-surface)" },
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
      {peak != null && <span className="text-[10px] font-medium">▴{peak}</span>}
    </span>
  );
}
