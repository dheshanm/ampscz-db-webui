"use client";

import { fmtDayDose } from "@/lib/format";
import { type CurvePoint, type DoseStep, doseSteps } from "@/lib/medication-exposure";
import { positionPct } from "@/lib/medications";
import { DoseReadout, LegendLine, LINE, NaShade, niceMax, ranges, Strip, type StripProps } from "./exposure-curve";
import { TrackLabels } from "./track-labels";

/** "1.33", and "· 1.2 taken" if that differs as shown. Nothing for a dose of 0: the line on the baseline says so. */
function stepLabels({ prescribed, taken, documented }: DoseStep): string[] {
  if (prescribed === null) return ["NA", ...(documented === null ? [] : [`· ${fmtDayDose(documented)} known`])];
  if (prescribed === 0) return [];
  const dose = fmtDayDose(prescribed);
  if (taken === null) return [dose, "· taken NA"];
  return fmtDayDose(taken) === dose ? [dose] : [dose, `· ${fmtDayDose(taken)} taken`];
}

/** Dose per day as steps: prescribed as an outline, taken as the fill below it. */
export function DailyDose({ points, exposure: e, ...strip }: StripProps) {
  const { w, color } = strip;
  const max = niceMax(Math.max(...points.flatMap((p) => [p.prescribedOnDay ?? 0, p.takenOnDay ?? 0, p.documentedOnDay ?? 0])));
  const y = (v: number) => 100 - (v / max) * 100;

  /**
   * Steps along a value, which holds from its point to the next. A null breaks
   * the line. `closed`: down to the baseline, to be filled.
   */
  const steps = (valueOf: (p: CurvePoint) => number | null, closed = false) => {
    let d = "";
    let pen = false;
    for (let i = 0; i + 1 < points.length; i++) {
      const v = valueOf(points[i]);
      if (v === null) {
        pen = false;
        continue;
      }
      const from = positionPct(points[i].date, w);
      const next = valueOf(points[i + 1]);
      d += pen ? `V${y(v)}` : closed ? `M${from} 100V${y(v)}` : `M${from} ${y(v)}`;
      d += `H${positionPct(points[i + 1].date, w)}`;
      if (closed && (next === null || i + 2 === points.length)) d += "V100Z";
      pen = true;
    }
    return d;
  };

  const gaps = ranges(points, w, (p) => p.prescribedOnDay === null);
  // Without this, an unknown dose taken would look like none taken.
  const takenUnknown = points.some((p) => p.prescribedOnDay !== null && p.takenOnDay === null);

  return (
    <Strip
      {...strip}
      measure="daily dose"
      max={max}
      ticks={[max, 0]}
      height={3}
      legend={
        <>
          <LegendLine color={color} label="prescribed" />
          <LegendFill color={color} opacity={0.35} label="taken" />
          {takenUnknown && <LegendFill color="var(--viz-other)" opacity={0.35} label="taken: NA" />}
          {gaps.length > 0 && <LegendLine color="var(--viz-other)" label="NA: known part" shaded />}
        </>
      }
      readout={
        <DoseReadout
          prescribed={e.prescribedOnDay}
          taken={e.takenOnDay}
          known={e.documented.prescribedOnDay}
          format={fmtDayDose}
        />
      }
      overlay={doseSteps(points).map((s) => {
        const left = positionPct(s.start, w);
        return (
          <TrackLabels
            key={s.start}
            labels={stepLabels(s)}
            left={left}
            width={positionPct(s.end, w) - left}
            top={`calc(${y(s.prescribed ?? s.documented ?? 0)}% - 0.75rem - 1px)`}
            // Clear of the vertical line of its step
            className="pl-1"
          />
        );
      })}
    >
      <NaShade spans={gaps} />
      <path d={steps((p) => (p.takenOnDay === null ? p.prescribedOnDay : null), true)} fill="var(--viz-other)" opacity={0.35} />
      <path d={steps((p) => p.takenOnDay, true)} fill={color} opacity={0.35} />
      <path
        d={steps((p) => (p.prescribedOnDay === null ? p.documentedOnDay : null))}
        {...LINE}
        stroke="var(--viz-other)"
        strokeWidth={1.5}
      />
      <path d={steps((p) => p.prescribedOnDay)} {...LINE} stroke={color} strokeWidth={2} />
    </Strip>
  );
}

function LegendFill({ color, opacity, label }: { color: string; opacity: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="h-2 w-4.5" style={{ background: color, opacity }} aria-hidden />
      {label}
    </div>
  );
}
