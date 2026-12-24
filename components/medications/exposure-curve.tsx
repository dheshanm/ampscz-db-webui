"use client";

import { fmtTotal } from "@/lib/format";
import type { ClassExposure, CurvePoint, Measure } from "@/lib/medication-exposure";
import { outsideWindow, positionPct, type Window } from "@/lib/medications";
import { cn } from "@/lib/utils";
import { useDateScrub } from "./date-slider";

export interface StripProps {
  /** Medication class. */
  title: string;
  unit: string;
  color: string;
  points: CurvePoint[];
  /** The measures on the selected date. */
  exposure: ClassExposure;
  w: Window;
  onDate: (date: string) => void;
}

/** Smallest 1 / 2 / 2.5 / 5 × 10^n that is at least the value. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return p * [1, 2, 2.5, 5, 10].find((k) => k * p >= v * 0.999999)!;
}

/** Stretches of the window (in %) from a point that matches to the next one that doesn't. */
export function ranges(points: CurvePoint[], w: Window, matches: (p: CurvePoint) => boolean): [number, number][] {
  const x = (i: number) => positionPct(points[Math.min(i, points.length - 1)].date, w);
  const out: [number, number][] = [];
  for (let i = 0; i < points.length; i++) {
    if (!matches(points[i])) continue;
    let j = i;
    while (j + 1 < points.length && matches(points[j + 1])) j++;
    out.push([x(i), x(j + 1)]);
    i = j;
  }
  return out;
}

export const LINE = { fill: "none", vectorEffect: "non-scaling-stroke", strokeLinejoin: "round" } as const;

/** Shading of the period in which a dose is NA. */
export function NaShade({ spans }: { spans: [number, number][] }) {
  return spans.map(([a, b]) => <rect key={a} x={a} y={0} width={b - a} height={100} fill="var(--viz-other)" opacity={0.14} />);
}

/**
 * A chart on the timeline's date axis, with its title and legend in the label
 * column. The date line of the timeline is the crosshair and the value on that
 * date is in the label column, so there is no tooltip; dragging on the chart
 * moves the date.
 */
export function Strip({
  title,
  measure,
  unit,
  color,
  w,
  onDate,
  max,
  ticks,
  height,
  legend,
  readout,
  overlay,
  className,
  children,
}: Omit<StripProps, "points" | "exposure"> & {
  /** "daily dose", "cumulative dose" */
  measure: string;
  max: number;
  /** Values labelled on the y-axis. */
  ticks: number[];
  /** Height of the plot in rem. */
  height: number;
  legend: React.ReactNode;
  /** The value on the selected date: the panel with the measures can be out of view. */
  readout: React.ReactNode;
  /** HTML over the plot: SVG text would be stretched. */
  overlay?: React.ReactNode;
  className?: string;
  /** SVG content in a 100 × 100 box, y downwards. */
  children: React.ReactNode;
}) {
  const scrub = useDateScrub(w, onDate);
  return (
    <div className={cn("grid border-t", className)} style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}>
      <div className="relative px-3 py-2 text-[11px] leading-tight text-muted-foreground">
        <div className="flex items-center gap-1.5 text-sm">
          <span className="size-2 shrink-0 rounded-sm" style={{ background: color }} />
          <span className="text-foreground">{title}</span> {measure}
        </div>
        <div className="flex items-baseline gap-x-2 pr-10">
          <span className="truncate">{unit}</span>
          <span className="ml-auto shrink-0 text-xs leading-none tabular-nums" title="On the selected date">
            {readout}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 pr-10">{legend}</div>
        {ticks.map((v) => (
          <span
            key={v}
            className="absolute right-0 -translate-y-1/2 tabular-nums"
            style={{ top: `calc(0.75rem + ${1 - v / max} * ${height}rem)` }}
          >
            {v.toLocaleString("en-US", { maximumFractionDigits: 2 })}
          </span>
        ))}
      </div>
      <div {...scrub} className="relative mx-2 my-3 cursor-ew-resize touch-none select-none" style={{ height: `${height}rem` }}>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
          role="img"
          aria-label={`${title}: ${measure} over time, ${unit}. The value on the selected date is given beside the chart.`}
        >
          {ticks.map((v) => (
            <line
              key={v}
              x1={0}
              x2={100}
              y1={100 - (v / max) * 100}
              y2={100 - (v / max) * 100}
              stroke="var(--viz-grid)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {children}
        </svg>
        {overlay}
      </div>
    </div>
  );
}

/** "1.33 · 1.27 taken": the taken dose only if it differs as shown. An NA comes with its known part. */
export function DoseReadout({
  prescribed,
  taken,
  known,
  format,
}: {
  prescribed: Measure;
  taken: Measure;
  /** Known part of the prescribed dose. */
  known: number | null;
  format: (n: number) => string;
}) {
  const na = <span className="font-medium text-amber-700 dark:text-amber-400">NA</span>;
  if (prescribed.value === null)
    return (
      <>
        {na} {known === null ? "none known" : `${format(known)} known`}
      </>
    );
  const dose = format(prescribed.value);
  return (
    <>
      <span className="font-medium text-foreground">{dose}</span>
      {taken.value === null ? <> · taken {na}</> : format(taken.value) !== dose && ` · ${format(taken.value)} taken`}
    </>
  );
}

type Series = "prescribed" | "taken" | "documented";

/** Cumulative dose. */
export function ExposureCurve({
  points: all,
  exposure: e,
  date,
  from,
  ...strip
}: StripProps & {
  /** The selected date. */
  date: string;
  /** First day that counts. null = from the first record on. */
  from: string | null;
}) {
  const { w, color } = strip;
  const points = from ? all.filter((p) => p.date >= from) : all;
  const max = niceMax(Math.max(...points.flatMap((p) => [p.prescribed ?? 0, p.taken ?? 0, p.documented])));
  const y = (v: number) => 100 - (v / max) * 100;

  /** One path per run of known points. */
  const path = (key: Series, keep: (p: CurvePoint) => boolean = () => true) => {
    let d = "";
    let pen = false;
    for (const p of points) {
      const v = p[key];
      if (v === null || !keep(p)) pen = false;
      else {
        d += `${pen ? "L" : "M"}${positionPct(p.date, w)} ${y(v)}`;
        pen = true;
      }
    }
    return d;
  };
  const gaps = ranges(points, w, (p) => p.prescribed === null);
  const now = e.cumulativePrescribed.value;

  return (
    <Strip
      {...strip}
      measure={from ? "cumulative dose since range start" : "cumulative dose"}
      max={max}
      ticks={[max, max / 2, 0]}
      height={5.5}
      legend={
        <>
          <LegendLine color={color} label="prescribed" />
          <LegendLine color={color} dash="4 3" label="taken" />
          {gaps.length > 0 && <LegendLine color="var(--viz-other)" label="NA: known part" shaded />}
        </>
      }
      readout={
        <DoseReadout
          prescribed={e.cumulativePrescribed}
          taken={e.cumulativeTaken}
          known={e.documented.prescribed}
          format={fmtTotal}
        />
      }
      overlay={
        now !== null &&
        !outsideWindow(date, w) && (
          <span
            className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full ring-2 ring-background"
            style={{ left: `${positionPct(date, w)}%`, top: `${y(now)}%`, background: color }}
          />
        )
      }
    >
      <NaShade spans={gaps} />
      <path d={path("documented", (p) => p.prescribed === null)} {...LINE} stroke="var(--viz-other)" strokeWidth={1.5} />
      <path d={path("prescribed")} {...LINE} stroke={color} strokeWidth={2} />
      <path d={path("taken")} {...LINE} stroke={color} strokeWidth={2} strokeDasharray="4 3" />
    </Strip>
  );
}

export function LegendLine({ color, dash, label, shaded }: { color: string; dash?: string; label: string; shaded?: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <svg width={18} height={8} aria-hidden>
        {shaded && <rect width={18} height={8} fill="var(--viz-other)" opacity={0.2} />}
        <line x1={0} x2={18} y1={4} y2={4} stroke={color} strokeWidth={2} strokeDasharray={dash} />
      </svg>
      {label}
    </div>
  );
}
