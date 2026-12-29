import { cn } from "@/lib/utils";

/**
 * A rating as a bar on its scale, with lines where a new range begins. `reach`: a higher value of a longer time
 * frame, as a thin line with a tick at its end. Text next to it has to say the values.
 */
export function RatingBar({
  value,
  reach,
  max = 6,
  lines = [3, 6],
  className,
}: {
  /** null = not rated: only the scale. */
  value: number | null;
  reach?: number | null;
  max?: number;
  lines?: number[];
  className?: string;
}) {
  const at = (v: number) => `${(v / max) * 100}%`;
  return (
    <span aria-hidden className={cn("relative block h-3.5 border-l border-(--viz-context)", className)}>
      {lines.map((v) => (
        <span key={v} className="absolute inset-y-0 border-l border-dashed border-(--viz-context)" style={{ left: at(v) }} />
      ))}
      {value !== null && reach != null && reach > value && (
        <>
          <span
            className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-(--viz-1) opacity-50"
            style={{ left: at(value), width: at(reach - value) }}
          />
          <span className="absolute inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-(--viz-1)" style={{ left: at(reach) }} />
        </>
      )}
      {value !== null && value > 0 && (
        <span className="absolute inset-y-[3px] left-0 rounded-r-[3px] bg-(--viz-1)" style={{ width: at(value) }} />
      )}
    </span>
  );
}
