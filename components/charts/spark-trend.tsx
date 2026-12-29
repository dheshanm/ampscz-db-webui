import type { ReactNode } from "react";
import Link from "@/components/nav/app-link";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** The visit of the page, or the one it is compared with. */
export type SparkMark = "now" | "before";

export interface SparkPoint {
  key: string;
  /** null = no score: the line breaks. */
  value: number | null;
  mark: SparkMark | null;
  /** null = nothing to open. */
  href: string | null;
  /** For screen readers. */
  label: string;
  /** A TooltipCard. */
  tooltip: ReactNode;
}

export function SparkDot({
  mark,
  className,
  style,
}: {
  mark: SparkMark | null;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "block rounded-full",
        mark === "now" && "size-2.5 bg-(--viz-1) ring-2 ring-background",
        mark === "before" && "size-2.5 border-2 border-(--viz-1) bg-background",
        !mark && "size-1 bg-(--viz-1)",
        className,
      )}
      style={style}
    />
  );
}

/**
 * A score over the visits, small, next to its number. Visits are evenly spaced, as in ScoreTrend. The values are in the
 * tooltips, so that a sketch of the course is all it has to be.
 */
export function SparkTrend({
  points,
  max,
  from,
  to,
  cellProps,
  className,
}: {
  points: SparkPoint[];
  /** Top of the axis (axisMax). */
  max: number;
  /** Names of the first and the last visit. */
  from: string;
  to: string;
  /** Arrow keys (useGridKeys), by point. */
  cellProps: (column: number) => object;
  className?: string;
}) {
  const n = points.length;
  let line = "";
  points.forEach(({ value }, i) => {
    if (value === null) return;
    line += `${(points[i - 1]?.value ?? null) === null ? "M" : "L"}${(((i + 0.5) / n) * 100).toFixed(2)} ${(100 - (value / max) * 100).toFixed(2)}`;
  });
  return (
    <div className={cn("text-[10px] text-muted-foreground", className)}>
      <div className="relative h-13">
        <div className="absolute inset-x-0 top-1.5 bottom-1 border-b border-(--viz-other)">
          <svg
            aria-hidden
            className="absolute inset-0 size-full overflow-visible"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <path
              d={line}
              fill="none"
              stroke="var(--viz-1)"
              strokeWidth={1.5}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
        {points.map((p, i) => {
          const place = { left: `${(i / n) * 100}%`, width: `${100 / n}%` };
          const props = {
            ...cellProps(i),
            "aria-label": p.label,
            className: cn("absolute inset-y-0 rounded-sm hover:bg-foreground/8", FOCUS),
            style: place,
          };
          const dot = p.value !== null && (
            <span className="absolute inset-x-0 top-1.5 bottom-1">
              <SparkDot
                mark={p.mark}
                className="absolute left-1/2 -translate-x-1/2 translate-y-1/2"
                style={{ bottom: `${(p.value / max) * 100}%` }}
              />
            </span>
          );
          return (
            <Tooltip key={p.key} disableHoverableContent>
              <TooltipTrigger asChild>
                {p.href ? (
                  <Link {...props} href={p.href} prefetch={false}>
                    {dot}
                  </Link>
                ) : (
                  <span {...props} role="img">
                    {dot}
                  </span>
                )}
              </TooltipTrigger>
              {p.tooltip}
            </Tooltip>
          );
        })}
      </div>
      <div aria-hidden className="flex justify-between leading-3">
        <span>{from}</span>
        <span>{to}</span>
      </div>
    </div>
  );
}
