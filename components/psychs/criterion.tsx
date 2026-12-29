import { Check } from "lucide-react";
import Link from "@/components/nav/app-link";
import { CELL, CELL_LINK, fieldHref } from "@/components/subject/visit-table";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel } from "@/lib/events";
import { PHASE_TEXTS, STATUS_LABELS, SYMPTOMS } from "@/lib/psychs/catalog";
import type { Criterion, CriterionState } from "@/lib/psychs/evaluate";
import { cn } from "@/lib/utils";
import { StatusMark } from "./marks";
import { PSYCHOSIS_SHORT, PSYCHOSIS_TEXTS } from "./texts";

/** The result of one criterion at one visit, in words and as a cell. */

const STATE_SHORT: Record<Exclude<CriterionState, "met">, string> = {
  notMet: "Not met",
  afterPsychosis: "After psychosis",
  undetermined: "Not determined",
  notAsked: "",
};
const STATE_TEXTS: Record<Exclude<CriterionState, "met">, string> = {
  notMet: "Not met.",
  afterPsychosis:
    "The criteria for a psychosis are met, at this visit or an earlier one. The form no longer looks at this criterion then.",
  undetermined: "The form doesn’t settle it: something it needs isn’t recorded, or none of its outcomes applies.",
  notAsked: "Only asked at screening.",
};

/** By a single symptom, the form doesn't tell "first" from "again". */
const timeText = (c: Criterion, bySymptom: boolean) =>
  c.time === null || (bySymptom && c.time !== "earlier") ? "Met" : PSYCHOSIS_SHORT[c.time];

/** The result in one or two words. */
export const criterionText = (c: Criterion, bySymptom: boolean) =>
  c.state !== "met" ? STATE_SHORT[c.state] : c.phase ? STATUS_LABELS[c.phase] : timeText(c, bySymptom);

export function CriterionCell({
  title,
  text,
  criterion: c,
  isPsychosis,
  hasPhases,
  symptoms,
  event,
  href,
  cell,
  className,
}: {
  title: string;
  /** What the criterion means. */
  text?: string;
  criterion: Criterion;
  isPsychosis?: boolean;
  /** Its phases rest on symptoms, and can be explained by them. */
  hasPhases?: boolean;
  /** 1–15, those by which it is met. Left out in the row of a single symptom. */
  symptoms?: number[];
  event: string;
  /** The form with its variable. */
  href: string;
  /** Arrow keys (useGridKeys). */
  cell: object;
  className?: string;
}) {
  if (c.state === "notAsked")
    return (
      <td
        {...cell}
        title={STATE_TEXTS.notAsked}
        aria-label={`${title}, ${eventLabel(event)}: only asked at screening`}
        className={cn(CELL, "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}
      />
    );
  const met = c.state === "met";
  const names = (symptoms ?? []).map((n) => SYMPTOMS[n - 1].label);
  const label = `${title}, ${eventLabel(event)}: ${criterionText(c, symptoms === undefined)}${names.length > 0 ? `, ${names.join(", ")}` : ""}`;
  return (
    <td className={CELL}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            {...cell}
            href={fieldHref({ href }, c.field)}
            aria-label={label}
            prefetch={false}
            className={cn(CELL_LINK, "px-2 py-1.5", className)}
          >
            <span className={cn("flex items-start gap-1.5", met ? "font-medium" : "text-muted-foreground")}>
              <CriterionMark criterion={c} isPsychosis={isPsychosis} className="mt-0.5" />
              {criterionText(c, symptoms === undefined)}
            </span>
            {names.length > 0 && (
              <span className="mt-0.5 block pl-4.5 text-muted-foreground">
                {names.length === 1 ? "1 symptom" : `${names.length} symptoms`}
              </span>
            )}
          </Link>
        </TooltipTrigger>
        <CriterionCard title={title} text={text} criterion={c} hasPhases={hasPhases} symptoms={symptoms} event={event} />
      </Tooltip>
    </td>
  );
}

export function CriterionMark({
  criterion: c,
  isPsychosis,
  className,
}: {
  criterion: Criterion;
  isPsychosis?: boolean;
  className?: string;
}) {
  if (c.state === "undetermined") return <StatusMark status="undetermined" className={className} />;
  if (c.state !== "met") return null;
  if (c.phase || isPsychosis) return <StatusMark status={c.phase ?? "psychosis"} className={className} />;
  return <Check aria-hidden className={cn("size-3 shrink-0", className)} strokeWidth={3} />;
}

/** Tooltip: what the criterion means, its result, and what led to it. */
export function CriterionCard({
  title,
  text,
  criterion: c,
  hasPhases,
  symptoms,
  event,
}: {
  title: string;
  text?: string;
  criterion: Criterion;
  hasPhases?: boolean;
  symptoms?: number[];
  event: string;
}) {
  if (c.state === "notAsked") return null;
  const names = (symptoms ?? []).map((n) => SYMPTOMS[n - 1].label);
  return (
    <TooltipCard className="max-w-80 space-y-1">
      <div className="font-medium">
        {title} · {eventLabel(event)}
      </div>
      {text && <div className="text-muted-foreground">{text}.</div>}
      {c.state !== "met" ? (
        <div>{STATE_TEXTS[c.state]}</div>
      ) : (
        <div>
          <span className="font-medium">{criterionText(c, symptoms === undefined)}.</span>{" "}
          {c.phase && hasPhases && `${PHASE_TEXTS[c.phase]}.`}
          {c.time && symptoms && PSYCHOSIS_TEXTS[c.time]}
        </div>
      )}
      {names.length > 0 && (
        <div>
          {c.phase ? `In ${STATUS_LABELS[c.phase].toLowerCase()}` : "By"}: {names.join(", ")}
        </div>
      )}
      <div className="font-mono text-[11px] text-muted-foreground">{c.field}</div>
    </TooltipCard>
  );
}
