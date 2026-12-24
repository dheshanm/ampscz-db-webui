import type { CSSProperties } from "react";
import { fmtTotal } from "@/lib/format";
import type { CurvePoint } from "@/lib/medication-exposure";
import { cn } from "@/lib/utils";

/** In the colors of all classes that have a chart: gray would read as NA. */
function stripes(colors: string[]): CSSProperties {
  const step = 100 / colors.length;
  return { background: `linear-gradient(to right, ${colors.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(", ")})` };
}
const DASHED: CSSProperties = { maskImage: "repeating-linear-gradient(to right, black 0 4px, transparent 4px 7px)" };
const NA = "var(--viz-other)";

/** One legend for all charts of the exposure over time, with only the marks in use. */
export function ExposureLegend({ curves }: { curves: { color: string; points: CurvePoint[] }[] }) {
  const colors = curves.map((c) => c.color);
  const points = curves.flatMap((c) => c.points);
  // Where both are the same, the solid line covers the dashed one.
  const dashed = points.some((p) => p.prescribed !== null && p.taken !== null && fmtTotal(p.prescribed) !== fmtTotal(p.taken));
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-normal text-muted-foreground">
      <Item label="prescribed" className="h-0.5" style={stripes(colors)} />
      <Item label="taken, daily" className="h-2 opacity-35" style={stripes(colors)} />
      {dashed && <Item label="taken, cumulative" className="h-0.5" style={{ ...stripes(colors), ...DASHED }} />}
      {points.some((p) => p.prescribedOnDay !== null && p.takenOnDay === null) && (
        <Item label="taken: NA" className="h-2 opacity-35" style={{ background: NA }} />
      )}
      {points.some((p) => p.prescribed === null || p.prescribedOnDay === null) && (
        <Item label="NA: known part" className="h-0.5" style={{ background: NA }} shaded />
      )}
    </ul>
  );
}

function Item({ label, className, style, shaded }: { label: string; className: string; style: CSSProperties; shaded?: boolean }) {
  return (
    <li className="flex items-center gap-1.5 whitespace-nowrap">
      <span className={cn("flex h-2 w-4.5 items-center", shaded && "bg-(--viz-other)/20")} aria-hidden>
        <span className={cn("w-full", className)} style={style} />
      </span>
      {label}
    </li>
  );
}
