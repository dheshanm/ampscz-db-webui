import { Fragment } from "react";
import { TooltipCard } from "@/components/tooltip-card";
import { eventLabel } from "@/lib/events";
import { FREQUENCIES, SEVERITIES, type Symptom } from "@/lib/psychs/catalog";
import type { SymptomRating } from "@/lib/psychs/evaluate";

export const severityText = (v: number) => `${v} – ${SEVERITIES[v]}`;

/** Tooltip: all ratings of a symptom at a visit, whichever of them is pointed at. */
export function RatingCard({
  symptom: s,
  rating: { severity, frequency, sinceLast, pastYear, lifetime },
  event,
  previous,
  field,
}: {
  symptom: Symptom;
  rating: SymptomRating;
  event: string;
  /** Its severity in the month before the previous visit. */
  previous?: { event: string; severity: number | null };
  field: string;
}) {
  const others: [string, number | null][] = [
    ["Since the previous visit", sinceLast],
    ["Past year", pastYear],
    ["Lifetime", lifetime],
    ...(previous ? [[`At ${eventLabel(previous.event)}`, previous.severity] as [string, number | null]] : []),
  ];
  return (
    <TooltipCard className="max-w-80 space-y-1.5">
      <div className="font-medium">
        {s.label} · {eventLabel(event)}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="text-muted-foreground">Past month</dt>
        <dd>{severity === null ? "Not rated" : severityText(severity)}</dd>
        {frequency !== null && severity !== 0 && (
          <>
            <dt className="text-muted-foreground">Frequency</dt>
            <dd>
              {frequency} – {FREQUENCIES[frequency]}
            </dd>
          </>
        )}
        {others.map(
          ([label, value]) =>
            value !== null && (
              <Fragment key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{severityText(value)}</dd>
              </Fragment>
            ),
        )}
      </dl>
      <div className="font-mono text-[11px] text-muted-foreground">{field}</div>
    </TooltipCard>
  );
}
