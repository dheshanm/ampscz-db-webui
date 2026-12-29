"use client";

import { Fragment } from "react";
import { axisMax, ScoreAxis, ScoreTrend } from "@/components/charts/score-trend";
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
  RowName,
  VisitTable,
} from "@/components/subject/visit-table";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel, timepointLabel } from "@/lib/events";
import { formatStudyDay } from "@/lib/medications";
import {
  psychsVar,
  SCORE_KEYS,
  type ScoreKey,
  SCORES,
  type Status,
  STATUS_LABELS,
  STATUS_TEXTS,
  SYMPTOM_GROUPS,
  type SymptomGroup,
  SYMPTOMS,
} from "@/lib/psychs/catalog";
import { peakOf, type PsychsResult } from "@/lib/psychs/evaluate";
import type { Conversion } from "@/lib/queries/conversion";
import { cn } from "@/lib/utils";
import { COLUMN, type PsychsColumn } from "./column";
import { CriteriaTable } from "./criteria-table";
import { ProductLegend, PsychsLegend, SeverityLegend, VisitsLegend } from "./legend";
import { StatusMark } from "./marks";
import { ScoreItemRows, scoreRowKeys } from "./score-items";
import { symptomRowKeys, SymptomRows } from "./symptom-rows";
import { noTotalText, PSYCHOSIS_SHORT, PSYCHOSIS_TEXTS } from "./texts";

const GROUPS = Object.keys(SYMPTOM_GROUPS) as SymptomGroup[];

export function Psychs({
  visits,
  conversion,
}: {
  visits: PsychsColumn[];
  conversion: (Conversion & { day: number | null }) | null;
}) {
  const url = useUrlState();
  const score = SCORE_KEYS.find((k) => k === url.get("score")) ?? null;
  const scores = score ? [score] : SCORE_KEYS;
  const open = url.setOf("open");
  /** Rows of the arrow keys, from top to bottom. */
  const rows = [
    "status",
    ...scores.flatMap((k) => scoreRowKeys(k, open.has(k))),
    ...SYMPTOMS.flatMap((s) => symptomRowKeys(s.n, open.has(String(s.n)))),
  ];
  const { table, move, cellProps } = useGridKeys(rows.length, visits.length);
  const rowOf = (key: string) => rows.indexOf(key);
  const results = visits.flatMap((v) => v.result ?? []);
  const criteria = results.flatMap((r) => r.criteria);
  const opened = results.flatMap((r) =>
    r.ratings.filter((x) => open.has(String(x.n))).flatMap((x) => [x.psychosis, x.apss, x.bips]),
  );
  const statuses = new Set<Status>([
    ...results.map((r) => r.status),
    ...[...criteria, ...opened].flatMap((c) => c.phase ?? []),
    ...(opened.some((c) => c.state === "met" && c.phase === null) ? (["psychosis"] as const) : []),
    ...([...criteria, ...opened].some((c) => c.state === "undetermined") ? (["undetermined"] as const) : []),
  ]);

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <TabHeading
          title="PSYCHS"
          text="Status and positive symptoms by visit. A row opens its details, a number the form."
          legend={
            <PsychsLegend statuses={statuses}>
              <SeverityLegend peaks={results.some((r) => r.ratings.some((x) => peakOf(x) !== null))} />
              {scores.includes("caarms") && open.has("caarms") && <ProductLegend />}
              <VisitsLegend missing={visits.some((v) => v.missing)} />
            </PsychsLegend>
          }
        >
          <div role="group" aria-label="Total score" className="flex items-center gap-1.5">
            <span className="text-muted-foreground">Total score</span>
            <PressButton
              pressed={score === null}
              title="All three above each other, each with its own axis"
              onClick={() => url.set("score", null)}
            >
              All
            </PressButton>
            {SCORE_KEYS.map((k) => (
              <PressButton key={k} pressed={k === score} title={SCORES[k].text} onClick={() => url.set("score", k)}>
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
          {...COLUMN}
          ref={table}
          role="grid"
          aria-label="PSYCHS by visit"
          onKeyDown={move}
        >
          <tr>
            <th scope="row" className={cn(FIRST, "py-2 pl-6 align-top text-sm font-medium")}>
              Status
            </th>
            {visits.map((v, i) =>
              v.result ? (
                <StatusCell key={v.event} visit={v} result={v.result} cell={cellProps(rowOf("status"), i)} />
              ) : (
                <MissingCell key={v.event} what="PSYCHS" {...cellProps(rowOf("status"), i)} />
              ),
            )}
          </tr>
          {scores.map((k) => (
            <ScoreRows
              key={k}
              visits={visits}
              score={k}
              compact={score === null}
              open={open.has(k)}
              onToggle={() => url.toggleIn("open", k)}
              cell={(row, i) => cellProps(rowOf(row), i)}
            />
          ))}
          {GROUPS.map((group) => (
            <Fragment key={group}>
              <GroupRow label={SYMPTOM_GROUPS[group]} visits={visits} />
              {SYMPTOMS.filter((s) => s.group === group).map((s) => (
                <SymptomRows
                  key={s.n}
                  symptom={s}
                  visits={visits}
                  open={open.has(String(s.n))}
                  onToggle={() => url.toggleIn("open", String(s.n))}
                  cell={(row, i) => cellProps(rowOf(row), i)}
                />
              ))}
            </Fragment>
          ))}
        </VisitTable>
      </section>
      <CriteriaTable visits={visits} all={url.get("all") === "1"} onAll={(all) => url.set("all", all ? "1" : null)} />
    </div>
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

/** A total over the visits. Those of the other interviews open to their items; those of the PSYCHS are its symptoms. */
function ScoreRows({
  visits,
  score,
  compact,
  open,
  onToggle,
  cell,
}: {
  visits: PsychsColumn[];
  score: ScoreKey;
  compact: boolean;
  open: boolean;
  onToggle: () => void;
  /** Arrow keys: by the key of a row (scoreRowKeys) and the column. */
  cell: (row: string, column: number) => object;
}) {
  const { label, max: scaleMax, text, parts } = SCORES[score];
  const max = axisMax(
    visits.map((v) => v.result?.scores[score] ?? null),
    scaleMax,
  );
  const row = (
    <tr>
      <RowName
        label={label}
        open={open}
        onToggle={parts && onToggle}
        hint={
          <>
            <p>{text}.</p>
            <p className="mt-1">{parts ? "Opens to its items." : "It is made of the 15 symptoms below."}</p>
          </>
        }
      >
        <span className="-mt-1.5 block pl-3 text-muted-foreground">
          0–{scaleMax}
          {max < scaleMax && `, shown to ${max}`}
        </span>
        <ScoreAxis max={max} />
      </RowName>
      <td colSpan={visits.length} className={CELL}>
        <ScoreTrend
          max={max}
          compact={compact}
          emptyFill={MISSING_FILL}
          cellProps={(i) => cell(score, i)}
          points={visits.map((v) => {
            if (!v.result) return null;
            const value = v.result.scores[score];
            const note = noTotalText(v.result);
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
  return (
    <>
      {row}
      {open && <ScoreItemRows score={score} visits={visits} cell={cell} />}
    </>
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
