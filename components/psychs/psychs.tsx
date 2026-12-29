"use client";

import { Fragment } from "react";
import { axisMax, ScoreAxis, ScoreTrend } from "@/components/charts/score-trend";
import { SeverityMark } from "@/components/charts/severity";
import { useGridKeys } from "@/components/charts/use-grid-keys";
import Link from "@/components/nav/app-link";
import { PressButton } from "@/components/press-button";
import { TabHeading } from "@/components/subject/tab-heading";
import { useUrlState } from "@/components/subject/use-url-state";
import {
  CELL,
  CELL_LINK,
  fieldHref,
  FIRST,
  GroupRow,
  MISSING_FILL,
  MissingCell,
  type VisitColumn,
  VisitTable,
} from "@/components/subject/visit-table";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel, timepointLabel } from "@/lib/events";
import { formatStudyDay } from "@/lib/medications";
import {
  FREQUENCIES,
  psychsVar,
  SCORE_KEYS,
  type ScoreKey,
  SCORES,
  SEVERITIES,
  STATUS_LABELS,
  STATUS_TEXTS,
  type Symptom,
  SYMPTOM_GROUPS,
  type SymptomGroup,
  SYMPTOMS,
} from "@/lib/psychs/catalog";
import { peakOf, type PsychosisTime, type PsychsResult } from "@/lib/psychs/evaluate";
import type { PsychsVisit } from "@/lib/psychs/history";
import type { Conversion } from "@/lib/queries/conversion";
import { cn } from "@/lib/utils";
import { PsychsLegend } from "./legend";
import { StatusMark } from "./marks";

/** `href` leads to the form with symptoms 1–8. */
export type PsychsColumn = VisitColumn &
  PsychsVisit & {
    /** The form with symptoms 9–15 and the overall criteria. */
    criteriaHref: string;
  };

type CellProps = ReturnType<typeof useGridKeys>["cellProps"];

const GROUPS = Object.keys(SYMPTOM_GROUPS) as SymptomGroup[];
/** Rows of the arrow keys: the status and the score come before the symptoms. */
const [STATUS_ROW, SCORE_ROW, FIRST_SYMPTOM_ROW] = [0, 1, 2];

const PSYCHOSIS_SHORT: Record<PsychosisTime, string> = {
  first: "First met",
  sinceLast: "Met again",
  earlier: "Met earlier",
};
const PSYCHOSIS_TEXTS: Record<PsychosisTime, string> = {
  first: "The criteria are met for the first time at this visit.",
  sinceLast: "The criteria were met at an earlier visit, and again since the previous one.",
  earlier: "The criteria were met at an earlier visit, but not since the previous one.",
};

export function Psychs({
  visits,
  conversion,
}: {
  visits: PsychsColumn[];
  conversion: (Conversion & { day: number | null }) | null;
}) {
  const url = useUrlState();
  const score = SCORE_KEYS.find((k) => k === url.get("score")) ?? "psychs";
  const { table, move, cellProps } = useGridKeys(FIRST_SYMPTOM_ROW + SYMPTOMS.length, visits.length);
  const results = visits.flatMap((v) => v.result ?? []);

  return (
    <section className="space-y-2">
      <TabHeading
        title="PSYCHS"
        text="Status and positive symptoms by visit. A number opens its variable in the form."
        legend={
          <PsychsLegend
            statuses={new Set(results.map((r) => r.status))}
            peaks={results.some((r) => r.ratings.some((x) => peakOf(x) !== null))}
            missing={visits.some((v) => v.missing)}
          />
        }
      >
        <div role="group" aria-label="Total score" className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Total score</span>
          {SCORE_KEYS.map((k) => (
            <PressButton
              key={k}
              pressed={k === score}
              title={SCORES[k].text}
              onClick={() => url.set("score", k === "psychs" ? null : k)}
            >
              {SCORES[k].label.replace(" total", "")}
            </PressButton>
          ))}
        </div>
      </TabHeading>
      {conversion && (
        <p className="text-sm">
          <span className="font-medium">Conversion to psychosis</span> recorded by the study
          {conversion.date && ` on ${conversion.date}`}
          {conversion.day !== null && ` (${formatStudyDay(conversion.day)})`}
          {conversion.timepoint && `, ${timepointLabel(conversion.timepoint)}`}.
        </p>
      )}
      <VisitTable
        visits={visits}
        label="Past month"
        what="PSYCHS"
        minColumn={6}
        maxColumn={11}
        ref={table}
        role="grid"
        aria-label="PSYCHS by visit"
        onKeyDown={move}
      >
        <tr>
          <th scope="row" className={cn(FIRST, "py-2 align-top text-sm font-medium")}>
            Status
          </th>
          {visits.map((v, i) =>
            v.result ? (
              <StatusCell key={v.event} visit={v} result={v.result} cell={cellProps(STATUS_ROW, i)} />
            ) : (
              <MissingCell key={v.event} what="PSYCHS" {...cellProps(STATUS_ROW, i)} />
            ),
          )}
        </tr>
        <ScoreRow visits={visits} score={score} cellProps={cellProps} />
        {GROUPS.map((group) => (
          <Fragment key={group}>
            <GroupRow label={SYMPTOM_GROUPS[group]} visits={visits} />
            {SYMPTOMS.filter((s) => s.group === group).map((s) => (
              <SymptomRow key={s.n} symptom={s} visits={visits} cellProps={cellProps} />
            ))}
          </Fragment>
        ))}
      </VisitTable>
    </section>
  );
}

function StatusCell({ visit, result: r, cell }: { visit: PsychsColumn; result: PsychsResult; cell: object }) {
  const field = psychsVar(r.version, "ac31");
  const plain = r.status === "never" || r.status === "undetermined";
  return (
    <td className={CELL}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            {...cell}
            href={fieldHref({ href: visit.criteriaHref }, field)}
            prefetch={false}
            className={cn(CELL_LINK, "px-2 py-2")}
          >
            <span className={cn("flex items-start gap-1.5", plain ? "text-muted-foreground" : "font-medium")}>
              <StatusMark status={r.status} className="mt-0.5" />
              {STATUS_LABELS[r.status]}
            </span>
            {r.psychosis && <span className="mt-0.5 block pl-4.5 text-muted-foreground">{PSYCHOSIS_SHORT[r.psychosis]}</span>}
          </Link>
        </TooltipTrigger>
        <TooltipCard className="max-w-72 space-y-1">
          <div className="font-medium">Status · {eventLabel(visit.event)}</div>
          <div>{STATUS_TEXTS[r.status]}.</div>
          {r.psychosis && <div>{PSYCHOSIS_TEXTS[r.psychosis]}</div>}
          <div className="font-mono text-[11px] text-muted-foreground">{field}</div>
        </TooltipCard>
      </Tooltip>
    </td>
  );
}

function ScoreRow({ visits, score, cellProps }: { visits: PsychsColumn[]; score: ScoreKey; cellProps: CellProps }) {
  const { label, max: scaleMax } = SCORES[score];
  const max = axisMax(
    visits.map((v) => v.result?.scores[score] ?? null),
    scaleMax,
  );
  return (
    <tr>
      <th scope="row" className={cn(FIRST, "py-2 align-top")}>
        <span className="block text-sm font-medium">{label}</span>
        <span className="text-muted-foreground">
          0–{scaleMax}
          {max < scaleMax && `, shown to ${max}`}
        </span>
        <ScoreAxis max={max} />
      </th>
      <td colSpan={visits.length} className={CELL}>
        <ScoreTrend
          max={max}
          emptyFill={MISSING_FILL}
          cellProps={(i) => cellProps(SCORE_ROW, i)}
          points={visits.map((v) => {
            if (!v.result) return null;
            const { scores, nRated } = v.result;
            const value = scores[score];
            const note = nRated < SYMPTOMS.length ? `${nRated} of ${SYMPTOMS.length} rated` : "Frequency missing";
            return {
              key: v.event,
              value,
              note,
              href: v.href,
              label: `${label}, ${eventLabel(v.event)}: ${value ?? `none, ${note}`}`,
              tooltip: <ScoresCard visit={v} result={v.result} note={note} />,
            };
          })}
        />
      </td>
    </tr>
  );
}

function ScoresCard({ visit, result, note }: { visit: PsychsColumn; result: PsychsResult; note: string }) {
  return (
    <TooltipCard className="max-w-72 space-y-1.5">
      <div className="font-medium">Totals · {eventLabel(visit.event)}</div>
      <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5">
        {SCORE_KEYS.map((k) => (
          <Fragment key={k}>
            <dt className="text-muted-foreground">{SCORES[k].label.replace(" total", "")}</dt>
            <dd className="text-right tabular-nums">
              {result.scores[k] === null ? note : `${result.scores[k]} of ${SCORES[k].max}`}
            </dd>
          </Fragment>
        ))}
      </dl>
    </TooltipCard>
  );
}

function SymptomRow({ symptom: s, visits, cellProps }: { symptom: Symptom; visits: PsychsColumn[]; cellProps: CellProps }) {
  const row = FIRST_SYMPTOM_ROW + s.n - 1;
  return (
    <tr>
      <th scope="row" className={cn(FIRST, "py-1.5")}>
        {s.label}
      </th>
      {visits.map((v, i) =>
        v.result ? (
          <SymptomCell key={v.event} symptom={s} visit={v} result={v.result} cell={cellProps(row, i)} />
        ) : (
          <MissingCell key={v.event} what="PSYCHS" {...cellProps(row, i)} />
        ),
      )}
    </tr>
  );
}

const severityText = (v: number) => `${v} – ${SEVERITIES[v]}`;

function SymptomCell({
  symptom: s,
  visit,
  result,
  cell,
}: {
  symptom: Symptom;
  visit: PsychsColumn;
  result: PsychsResult;
  cell: object;
}) {
  const rating = result.ratings[s.n - 1];
  const field = psychsVar(result.version, `${s.n}d1`);
  const peak = peakOf(rating);
  const { severity, frequency } = rating;
  const others: [string, number | null][] = [
    ["Since the previous visit", rating.sinceLast],
    ["Past year", rating.pastYear],
    ["Lifetime", rating.lifetime],
  ];
  return (
    <td className={cn(CELL, "p-px")}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            {...cell}
            href={fieldHref({ href: s.n <= 8 ? visit.href : visit.criteriaHref }, field)}
            prefetch={false}
            aria-label={`${s.label}, ${eventLabel(visit.event)}: ${severity === null ? "not rated" : severityText(severity)}${peak === null ? "" : `, ${peak} since the previous visit`}`}
            className="block h-7 rounded-sm -outline-offset-2 outline-foreground/50 hover:outline-2 focus-visible:outline-2 focus-visible:outline-foreground"
          >
            {severity === null ? (
              <span className="flex h-full items-center justify-center text-muted-foreground">·</span>
            ) : (
              <SeverityMark value={severity} peak={peak} className="h-full" />
            )}
          </Link>
        </TooltipTrigger>
        <TooltipCard className="max-w-80 space-y-1.5">
          <div className="font-medium">
            {s.label} · {eventLabel(visit.event)}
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
      </Tooltip>
    </td>
  );
}
