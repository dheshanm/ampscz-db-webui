import type { CSSProperties } from "react";
import type { Rating } from "@/lib/scid/evaluate";
import type { VisitOutcome } from "@/lib/scid/history";
import { cn } from "@/lib/utils";

/**
 * The marks of the SCID views: squares for diagnoses, circles for ratings of single criteria and symptoms.
 * All in one color; the shape and the text next to it carry the meaning.
 */

const COLOR = "var(--viz-1)";
const PALE = `color-mix(in oklab, ${COLOR} 22%, transparent)`;

export type DiagnosisMarkKind = "current" | "past" | "earlier" | "unclear";

/** What this visit says; null = not met, or not assessed. "earlier" is a mark of its own (metEarlier). */
export function markOf(o: VisitOutcome): DiagnosisMarkKind | null {
  if (o.state === "met") return o.time === "current" ? "current" : "past";
  return o.state === "unclear" ? "unclear" : null;
}

const SQUARES: Record<DiagnosisMarkKind, CSSProperties> = {
  current: { background: COLOR },
  past: { background: PALE, border: `1.5px solid ${COLOR}` },
  earlier: { border: "1.5px dashed var(--viz-other)" },
  unclear: {},
};

export function DiagnosisMark({ kind, className }: { kind: DiagnosisMarkKind; className?: string }) {
  if (kind === "unclear") return <QuestionMark className={className} />;
  return <span aria-hidden className={cn("inline-block size-3 shrink-0 rounded-[3px]", className)} style={SQUARES[kind]} />;
}

function QuestionMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-flex size-3 shrink-0 items-center justify-center font-mono text-[11px] font-semibold", className)}
    >
      ?
    </span>
  );
}

export const RATING_LABELS: Record<Rating, string> = {
  threshold: "Threshold",
  subthreshold: "Subthreshold",
  absent: "Absent",
  unclear: "Unclear",
};

const CIRCLES: Record<Exclude<Rating, "unclear">, CSSProperties> = {
  threshold: { background: COLOR, border: `1.5px solid ${COLOR}` },
  subthreshold: { background: `linear-gradient(to right, ${COLOR} 50%, transparent 50%)`, border: `1.5px solid ${COLOR}` },
  absent: { border: "1.5px solid var(--viz-context)" },
};

export function RatingMark({ rating, className }: { rating: Rating; className?: string }) {
  if (rating === "unclear") return <QuestionMark className={className} />;
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", className)} style={CIRCLES[rating]} />;
}

/** Behind the result of a visit. */
export const TINTS: Partial<Record<DiagnosisMarkKind, string>> = {
  current: `color-mix(in oklab, ${COLOR} 14%, transparent)`,
  past: `color-mix(in oklab, ${COLOR} 5%, transparent)`,
};

/** Fill of a visit without a SCID. */
export const MISSING_FILL: CSSProperties = {
  background:
    "repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in oklab, var(--foreground) 7%, transparent) 5px 6px)",
};
