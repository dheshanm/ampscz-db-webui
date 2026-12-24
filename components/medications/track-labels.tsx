import { cn } from "@/lib/utils";

/** Height of a lane, and of each further line in it (another dose, or overlapping records), in rem. */
export const LANE_REM = 2.5;
export const LINE_REM = 1.75;

/**
 * Text in a track. Its box is above the date line and hides whatever passes
 * behind it: a line through a date makes it unreadable.
 */
export const TRACK_LABEL = "z-[1] text-[10px] leading-3 whitespace-nowrap text-muted-foreground";
export const TRACK_LABEL_TEXT = "rounded-xs bg-background";

/**
 * One line of labels above a bar or step, most important first. A label that
 * doesn't fit wraps out of view: a cut-off dose would read as another dose.
 */
export function TrackLabels({
  labels,
  left,
  width,
  top,
  className,
}: {
  labels: string[];
  /** In % of the track. */
  left: number;
  width: number;
  /** CSS length. */
  top: string;
  className?: string;
}) {
  if (labels.length === 0) return null;
  return (
    <div
      className={cn("pointer-events-none absolute flex h-3 flex-wrap overflow-hidden", TRACK_LABEL, className)}
      style={{ left: `${left}%`, width: `${width}%`, top }}
    >
      {/* Without it, a first label that doesn't fit would stay on the first line. */}
      <span className="h-3 w-0" />
      {labels.map((l) => (
        <span key={l} className={cn("pr-1", TRACK_LABEL_TEXT)}>
          {l}
        </span>
      ))}
    </div>
  );
}
