import { Fragment } from "react";
import { TooltipCard } from "@/components/tooltip-card";
import { eventLabel } from "@/lib/events";
import { FREQUENCIES, SEVERITIES, severityRange, type Symptom, symptomCode, symptomName } from "@/lib/psychs/catalog";
import type { SymptomRating } from "@/lib/psychs/evaluate";

export const severityText = (v: number) => `${v} – ${SEVERITIES[v]}`;

/** What a symptom means, and which part of the form it is. */
export const SymptomHint = ({ symptom: s }: { symptom: Symptom }) => (
  <>
    <div>{s.text}.</div>
    <div>
      In the form: {symptomCode(s.n)} – {s.formTitle}
    </div>
  </>
);

/** Tooltip: all ratings of a symptom at a visit, whichever of them is pointed at. */
export function RatingCard({
  symptom: s,
  rating: { severity, frequency, sinceLast, pastYear, lifetime },
  event,
  previous,
  field,
  explain,
}: {
  symptom: Symptom;
  rating: SymptomRating;
  event: string;
  /** Its severity in the month before the previous visit. */
  previous?: { event: string; severity: number | null };
  field: string;
  /** Also say what the symptom and its severity mean. */
  explain?: boolean;
}) {
  const others: [string, number | null][] = [
    ["Since the previous visit", sinceLast],
    ["Past year", pastYear],
    ["Lifetime", lifetime],
  ];
  return (
    <TooltipCard className="max-w-80 space-y-1.5">
      <div className="font-medium">
        {symptomName(s.n)} · {eventLabel(event)}
      </div>
      {explain && (
        <div className="text-muted-foreground">
          <SymptomHint symptom={s} />
        </div>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="text-muted-foreground">Past month</dt>
        <dd>
          {severity === null ? "Not rated" : severityText(severity)}
          {explain && severity !== null && <div className="text-muted-foreground">{severityRange(severity)}</div>}
        </dd>
        {previous && (
          <>
            <dt className="text-muted-foreground">At {eventLabel(previous.event)}</dt>
            <dd>{previous.severity === null ? "Not rated" : severityText(previous.severity)}</dd>
          </>
        )}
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
