"use client";

import { Table2 } from "lucide-react";
import { CriteriaGauge } from "@/components/charts/criteria-gauge";
import { RatingGrid } from "@/components/charts/rating-grid";
import { FieldLink } from "@/components/form-view/field-link";
import { FormSummary, SummaryPart } from "@/components/form-view/form-summary";
import Link from "@/components/nav/app-link";
import { TooltipCard } from "@/components/tooltip-card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel } from "@/lib/events";
import { USE_CRITERIA, USE_CRITERIA_SHORT } from "@/lib/scid/catalog";
import type { CountSummary, DiagnosisSummary, RatedItem, SymptomSummary, VisitSummary } from "@/lib/scid/visit";
import { cn } from "@/lib/utils";
import { ScidLegend } from "./legend";
import { DiagnosisMark, markOf, RATING_LABELS, RatingMark } from "./marks";
import { OutcomeCard, outcomeDetails, outcomeText } from "./outcome";

const LINK = "rounded-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

const listOf = (n: number, what: string) => (n > 0 ? [`${n} ${what}`] : []);

/** The visit's SCID at a glance. Everything leads to its variable below. */
export function ScidSummary({ event, summary: s, acrossHref }: { event: string; summary: VisitSummary; acrossHref: string }) {
  const met = s.diagnoses.filter((d) => d.outcome.state === "met");
  const rest = [...listOf(s.nNotMet, "not met"), ...listOf(s.nNotAssessed, "not assessed")].join(", ");
  const gauges = [...s.moodCounts, ...s.substanceCounts.filter((c) => c.count.n > 0)];
  const symptoms = s.symptoms.filter((g) => g.notable.length > 0);
  const nSymptomsAsked = s.symptoms.reduce((n, g) => n + g.notable.length + g.nAbsent, 0);

  const marks = new Set(
    s.diagnoses.flatMap((d) => [markOf(d.outcome), d.outcome.metEarlier ? ("earlier" as const) : null]).filter((m) => m !== null),
  );
  const ratings = new Set(
    [...s.substanceCounts.flatMap((c) => c.items), ...symptoms.flatMap((g) => g.notable)].flatMap((i) => i.rating ?? []),
  );

  return (
    <FormSummary
      text="As the interviewer coded it. Click anything to go to its variable below."
      inShort={met.map((d) => d.label).join(", ") || "No diagnosis is met"}
      actions={
        <>
          <ScidLegend marks={marks} ratings={ratings} missing={false} />
          <Button variant="outline" size="xs" asChild>
            <Link href={acrossHref}>
              <Table2 /> Across visits
            </Link>
          </Button>
        </>
      }
    >
      <SummaryPart title="Diagnoses" text={rest && `${s.diagnoses.length > 0 ? "Others: " : ""}${rest}`}>
        {met.length === 0 && <p className="text-xs text-muted-foreground">No diagnosis is met at this visit.</p>}
        {s.diagnoses.length > 0 && (
          <ul className={cn("flex flex-wrap gap-2", met.length === 0 && "mt-2")}>
            {s.diagnoses.map((d) => (
              <li key={d.key}>
                <DiagnosisCard diagnosis={d} event={event} />
              </li>
            ))}
          </ul>
        )}
      </SummaryPart>

      {gauges.length > 0 && (
        <SummaryPart
          title="Counts"
          text="Coded 3 (threshold). The line marks how many it takes; a diagnosis needs more than that."
        >
          <ul className="flex flex-wrap gap-x-3 gap-y-3">
            {gauges.map((c) => (
              <li key={c.key}>
                <Gauge count={c} />
              </li>
            ))}
          </ul>
        </SummaryPart>
      )}

      {s.substanceCounts.length > 0 && (
        <SummaryPart title="Substance use" text="Criteria of the substances that were asked about">
          <RatingGrid
            label="Criteria of substance use disorders"
            columns={USE_CRITERIA.map((label, i) => ({ label, short: USE_CRITERIA_SHORT[i] }))}
            totalLabel="Threshold"
            rows={s.substanceCounts.map((c) => ({
              key: c.key,
              label: c.label,
              period: c.period,
              cells: c.items.map((i) =>
                i.rating ? { field: i.field, text: RATING_LABELS[i.rating], mark: <RatingMark rating={i.rating} /> } : null,
              ),
              total: `${c.count.n} of ${c.count.of}`,
            }))}
          />
        </SummaryPart>
      )}

      {nSymptomsAsked > 0 && (
        <SummaryPart title="Psychotic symptoms" text="Asked as “have you ever”">
          {symptoms.length === 0 ? (
            <p className="text-xs text-muted-foreground">None is coded subthreshold or threshold.</p>
          ) : (
            <dl className="space-y-1.5">
              {symptoms.map((g) => (
                <SymptomLine key={g.key} group={g} />
              ))}
            </dl>
          )}
        </SummaryPart>
      )}
    </FormSummary>
  );
}

function DiagnosisCard({ diagnosis: d, event }: { diagnosis: DiagnosisSummary; event: string }) {
  const o = d.outcome;
  const kind = markOf(o);
  const details = outcomeDetails(o);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <FieldLink field={o.field} className={cn(LINK, "block h-full border px-2.5 py-1.5 text-xs")}>
          <span className="flex items-center gap-1.5">
            {kind && <DiagnosisMark kind={kind} />}
            <span className={cn("text-sm", o.state === "met" && "font-medium")}>{d.label}</span>
          </span>
          <span className="block text-muted-foreground">{[outcomeText(d, o), details].filter(Boolean).join(" · ")}</span>
          {d.newSince && <span className="block font-medium">New since {eventLabel(d.newSince)}</span>}
          {o.metEarlier && (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <DiagnosisMark kind="earlier" />
              Met at {eventLabel(o.metEarlier)}
            </span>
          )}
        </FieldLink>
      </TooltipTrigger>
      <OutcomeCard diagnosis={d} outcome={o} event={event} />
    </Tooltip>
  );
}

function Gauge({ count: { label, period, isPast, count, items } }: { count: CountSummary }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <FieldLink field={items[0].field} className={cn(LINK, "flex flex-col items-center px-1 pb-1 text-xs")}>
          <CriteriaGauge n={count.n} of={count.of} needed={count.needed} pale={isPast} />
          <span className="font-medium">{label}</span>
          <span className="text-muted-foreground">{period}</span>
        </FieldLink>
      </TooltipTrigger>
      <TooltipCard className="space-y-1.5">
        <div className="font-medium">
          {label} · {period}
        </div>
        <ul className="space-y-0.5">
          {items.map((i) => (
            <Rated key={i.field} item={i} />
          ))}
        </ul>
        {count.formTotal !== null && (
          <div className="text-muted-foreground">The form’s own total is {count.formTotal}, which doesn’t match its items.</div>
        )}
      </TooltipCard>
    </Tooltip>
  );
}

function Rated({ item: { label, rating } }: { item: RatedItem }) {
  return (
    <li className={cn("flex items-center gap-2", (rating === null || rating === "absent") && "text-muted-foreground")}>
      <span className="flex w-3 justify-center">{rating ? <RatingMark rating={rating} /> : "·"}</span>
      <span className="flex-1">{label}</span>
      <span className="pl-4">{rating ? RATING_LABELS[rating] : "Not assessed"}</span>
    </li>
  );
}

function SymptomLine({ group: g }: { group: SymptomSummary }) {
  const others = [...listOf(g.nAbsent, "absent"), ...listOf(g.nNotAssessed, "not assessed")].join(", ");
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs">
      <dt className="w-40 shrink-0 text-muted-foreground">{g.label}</dt>
      {g.notable.map((i) => (
        <dd key={i.field}>
          <FieldLink
            field={i.field}
            title={`${RATING_LABELS[i.rating!]} (${i.field})`}
            className={cn(LINK, "flex items-center gap-1.5 px-1.5 py-1")}
          >
            <RatingMark rating={i.rating!} />
            {i.label}
            <span className="sr-only">: {RATING_LABELS[i.rating!]}</span>
          </FieldLink>
        </dd>
      ))}
      {others && <dd className="px-1.5 text-muted-foreground">{others}</dd>}
    </div>
  );
}
