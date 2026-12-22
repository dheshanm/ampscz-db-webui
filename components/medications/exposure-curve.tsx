"use client";

import type { CurvePoint } from "@/lib/medication-exposure";
import { positionPct, type Window } from "@/lib/medications";
import { useDateScrub } from "./date-slider";

type Series = "prescribed" | "taken" | "documented";

/** Smallest 1 / 2 / 2.5 / 5 × 10^n that is at least the value. */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return p * [1, 2, 2.5, 5, 10].find((k) => k * p >= v * 0.999999)!;
}

/**
 * Cumulative dose on the timeline's date axis. The date line of the timeline is
 * the crosshair and the panel above is the readout, so there is no tooltip;
 * dragging on the curve moves the date.
 */
export function ExposureCurve({
  title,
  unit,
  color,
  points,
  marker,
  w,
  onDate,
}: {
  title: string;
  unit: string;
  color: string;
  points: CurvePoint[];
  /** Cumulative prescribed dose on the selected date (null = NA). */
  marker: { date: string; value: number | null };
  w: Window;
  onDate: (date: string) => void;
}) {
  const scrub = useDateScrub(w, onDate);
  const max = niceMax(Math.max(...points.flatMap((p) => [p.prescribed ?? 0, p.taken ?? 0, p.documented])));
  const x = (p: CurvePoint) => positionPct(p.date, w);
  const y = (v: number) => 100 - (v / max) * 100;

  /** One path per run of known points. */
  const path = (key: Series, keep: (p: CurvePoint) => boolean = () => true) => {
    let d = "";
    let pen = false;
    for (const p of points) {
      const v = p[key];
      if (v === null || !keep(p)) pen = false;
      else {
        d += `${pen ? "L" : "M"}${x(p)} ${y(v)}`;
        pen = true;
      }
    }
    return d;
  };

  const gaps: [number, number][] = [];
  for (let i = 0; i < points.length; i++) {
    if (points[i].prescribed !== null) continue;
    let j = i;
    while (j + 1 < points.length && points[j + 1].prescribed === null) j++;
    gaps.push([x(points[i]), x(points[Math.min(j + 1, points.length - 1)])]);
    i = j;
  }

  const line = { fill: "none", vectorEffect: "non-scaling-stroke", strokeLinejoin: "round" } as const;
  return (
    <div className="grid border-t" style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}>
      <div className="relative px-3 py-2 text-[11px] leading-tight text-muted-foreground">
        <div className="flex items-center gap-1.5 text-sm text-foreground">
          <span className="size-2 shrink-0 rounded-sm" style={{ background: color }} />
          {title}
        </div>
        <div>{unit}</div>
        <div className="mt-1.5 space-y-0.5">
          <LegendLine color={color} label="prescribed" />
          <LegendLine color={color} dash="4 3" label="taken" />
          {gaps.length > 0 && <LegendLine color="var(--viz-other)" label="NA: documented part" shaded />}
        </div>
        {[max, max / 2, 0].map((v) => (
          <span key={v} className="absolute right-0 -translate-y-1/2 tabular-nums" style={{ top: `calc(0.75rem + ${y(v) / 100} * 5.5rem)` }}>
            {v.toLocaleString("en-US", { maximumFractionDigits: 2 })}
          </span>
        ))}
      </div>
      <div {...scrub} className="relative mx-2 my-3 h-22 cursor-ew-resize touch-none select-none">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
          role="img"
          aria-label={`${title}: cumulative dose over time, ${unit}. The values for the selected date are in the panel above.`}
        >
          {[0, 50, 100].map((g) => (
            <line key={g} x1={0} x2={100} y1={g} y2={g} stroke="var(--viz-grid)" vectorEffect="non-scaling-stroke" />
          ))}
          {gaps.map(([a, b]) => (
            <rect key={a} x={a} y={0} width={b - a} height={100} fill="var(--viz-other)" opacity={0.14} />
          ))}
          <path d={path("documented", (p) => p.prescribed === null)} {...line} stroke="var(--viz-other)" strokeWidth={1.5} />
          <path d={path("prescribed")} {...line} stroke={color} strokeWidth={2} />
          <path d={path("taken")} {...line} stroke={color} strokeWidth={2} strokeDasharray="4 3" />
        </svg>
        {marker.value !== null && (
          <span
            className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full ring-2 ring-background"
            style={{ left: `${positionPct(marker.date, w)}%`, top: `${y(marker.value)}%`, background: color }}
          />
        )}
      </div>
    </div>
  );
}

function LegendLine({ color, dash, label, shaded }: { color: string; dash?: string; label: string; shaded?: boolean }) {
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
