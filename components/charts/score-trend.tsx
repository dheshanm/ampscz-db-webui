"use client";

import type { ReactNode } from "react";
import Link from "@/components/nav/app-link";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const COLOR = "var(--viz-1)";
const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** Space for the numbers above the points and for the line on 0. The axis needs the same (ScoreAxis). */
const PLOT = "absolute inset-x-0 top-7 bottom-2.5";
const HEIGHT = "h-26";
/** For several trends above each other. */
const COMPACT_HEIGHT = "h-20";

export interface TrendPoint {
  key: string;
  /** null = no score: the line breaks. */
  value: number | null;
  /** Shown instead of a point: "12 of 15 rated". */
  note?: string;
  href: string;
  /** For screen readers. */
  label: string;
  /** A TooltipCard. */
  tooltip: ReactNode;
}

/** Top of the axis: a round part of the scale, so that low scores aren't squeezed onto the baseline. */
export function axisMax(values: (number | null)[], max: number): number {
  const highest = Math.max(0, ...values.map((v) => v ?? 0));
  return [1 / 6, 1 / 3, 1 / 2, 2 / 3, 1].map((part) => Math.round(max * part)).find((m) => m >= highest) ?? max;
}

/**
 * A score over the columns of a table, one per visit (all of the same width). Plain SVG and HTML in percent: it is
 * there before any script runs, and follows the width of the table.
 */
export function ScoreTrend({
  points,
  max,
  compact,
  emptyFill,
  cellProps,
}: {
  /** null = no visit. */
  points: (TrendPoint | null)[];
  max: number;
  compact?: boolean;
  /** Behind the columns without a visit. */
  emptyFill: React.CSSProperties;
  /** Arrow keys (useGridKeys), by column. */
  cellProps: (column: number) => object;
}) {
  const n = points.length;
  const y = (v: number) => (v / max) * 100;
  let line = "";
  points.forEach((p, i) => {
    const v = p?.value ?? null;
    if (v === null) return;
    line += `${(points[i - 1]?.value ?? null) === null ? "M" : "L"}${(((i + 0.5) / n) * 100).toFixed(3)} ${(100 - y(v)).toFixed(3)}`;
  });

  return (
    <div className={cn("relative", compact ? COMPACT_HEIGHT : HEIGHT)}>
      <div className={cn(PLOT, "pointer-events-none border-b border-(--viz-other)")}>
        <div className="absolute inset-x-0 top-0 border-t border-(--viz-grid)" />
        <svg aria-hidden className="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d={line} fill="none" stroke={COLOR} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      {points.map((p, i) => {
        const place = { left: `${(i / n) * 100}%`, width: `${100 / n}%` };
        const column = cn("absolute inset-y-0", i > 0 && "border-l", FOCUS);
        if (!p)
          return <div key={i} {...cellProps(i)} aria-label="No visit" className={column} style={{ ...place, ...emptyFill }} />;
        return (
          <Tooltip key={p.key}>
            <TooltipTrigger asChild>
              <Link
                {...cellProps(i)}
                href={p.href}
                prefetch={false}
                aria-label={p.label}
                className={cn(column, "group hover:bg-foreground/4")}
                style={place}
              >
                {p.value === null ? (
                  <span className="absolute inset-x-1 bottom-4 text-center text-[11px] text-muted-foreground">{p.note}</span>
                ) : (
                  <span className={PLOT}>
                    <span
                      className="absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-background group-hover:scale-125"
                      style={{ bottom: `${y(p.value)}%`, background: COLOR }}
                    />
                    <span
                      className="absolute left-1/2 -translate-x-1/2 pb-2 text-xs font-medium tabular-nums"
                      style={{ bottom: `${y(p.value)}%` }}
                    >
                      {p.value}
                    </span>
                  </span>
                )}
              </Link>
            </TooltipTrigger>
            {p.tooltip}
          </Tooltip>
        );
      })}
    </div>
  );
}

/** Its axis, for the column with the names. The parent is `relative` and as high as the trend. */
export function ScoreAxis({ max }: { max: number }) {
  return (
    <span aria-hidden className={cn(PLOT, "pointer-events-none text-[10px] text-muted-foreground tabular-nums")}>
      <span className="absolute top-0 right-1.5 -translate-y-1/2">{max}</span>
      <span className="absolute right-1.5 bottom-0 translate-y-1/2">0</span>
    </span>
  );
}
