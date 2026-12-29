"use client";

import { Fragment, type ReactNode } from "react";
import Link from "@/components/nav/app-link";
import { Toggle } from "@/components/form-view/form-toolbar";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel } from "@/lib/events";
import { type DiagnosisGroup, GROUP_LABELS } from "@/lib/scid/catalog";
import type { Rating, SectionCount } from "@/lib/scid/evaluate";
import type { VisitOutcome } from "@/lib/scid/history";
import { type DiagnosisRow, isNotable, type RatingRow, type SectionRows, type SymptomRows } from "@/lib/scid/table";
import { cn } from "@/lib/utils";
import { ScidLegend } from "./legend";
import { DiagnosisMark, markOf, RATING_LABELS, RatingMark, TINTS } from "./marks";
import { OutcomeCard, outcomeDetails, outcomeText } from "./outcome";
import { PERSONALITY_MARKS, type PersonalityRow, PersonalityRows } from "./personality-rows";
import { useDiagnosesParams } from "./use-diagnoses-params";
import {
  CELL,
  CELL_LINK,
  fieldHref,
  FIRST,
  GroupRow,
  MissingCell,
  NoneRow,
  RowName,
  SECTION_NAME,
  type VisitColumn,
  VisitTable,
} from "./visit-table";

const GROUPS = Object.keys(GROUP_LABELS) as DiagnosisGroup[];

export function Diagnoses({
  visits,
  diagnoses,
  personality,
  symptoms,
  questions,
}: {
  visits: VisitColumn[];
  diagnoses: DiagnosisRow[];
  /** Has a form of its own. null = not rated. */
  personality: PersonalityRow | null;
  symptoms: SymptomRows[];
  /** The interview question of each symptom. */
  questions: Record<string, string>;
}) {
  const { open, toggle, allDiagnoses, setAllDiagnoses, allSymptoms, setAllSymptoms } = useDiagnosesParams();
  const shown = diagnoses.filter((d) => allDiagnoses || d.relevant);
  const nHidden = diagnoses.filter((d) => !d.relevant).length;
  const symptomGroups = symptoms
    .map((g) => ({ ...g, rows: g.rows.filter((r) => allSymptoms || isNotable(r)) }))
    .filter((g) => g.rows.length > 0);
  const nSymptoms = symptoms.flatMap((g) => g.rows).length;
  const nAbsent = symptoms.flatMap((g) => g.rows).filter((r) => !isNotable(r)).length;

  const marks = new Set(
    shown
      .flatMap((d) => d.outcomes.flatMap((o) => (o ? [markOf(o), o.metEarlier ? ("earlier" as const) : null] : [])))
      .filter((m) => m !== null),
  );
  const personalityMark = personality && PERSONALITY_MARKS[personality.result.state];
  if (personalityMark) marks.add(personalityMark);
  const openPersonality = personality && open.has("schizotypal") ? personality.result : null;
  const ratings = new Set(
    [
      ...(openPersonality
        ? [...openPersonality.criteria, ...openPersonality.paranoid].map((i) => ({ ratings: [i.rating] }))
        : []),
      ...shown.filter((d) => open.has(d.key)).flatMap((d) => d.sections.flatMap((s) => s.rows)),
      ...symptomGroups.flatMap((g) => g.rows),
    ].flatMap((r) => r.ratings.filter((x) => x !== null)),
  );

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <Heading
          title="Diagnoses"
          text="SCID-5 results as the interviewers coded them. A row opens its criteria, a cell the form."
          legend={<ScidLegend marks={marks} ratings={ratings} missing={visits.some((v) => v.missing)} />}
        >
          {nHidden > 0 && visits.length > 0 && (
            <Toggle
              label={`Show all diagnoses (${nHidden} not met or not assessed)`}
              checked={allDiagnoses}
              onChange={setAllDiagnoses}
            />
          )}
        </Heading>
        <VisitTable visits={visits} label="Diagnosis">
          {shown.length === 0 && (
            <NoneRow visits={visits}>
              {visits.length > 0 ? "No diagnosis is met at any SCID of this subject." : "No SCID is recorded for this subject."}
            </NoneRow>
          )}
          {GROUPS.map((group) => {
            const rows = shown.filter((d) => d.group === group);
            return (
              rows.length > 0 && (
                <Fragment key={group}>
                  <GroupRow label={GROUP_LABELS[group]} visits={visits} />
                  {rows.map((d) => (
                    <DiagnosisRows key={d.key} row={d} visits={visits} open={open.has(d.key)} onToggle={() => toggle(d.key)} />
                  ))}
                </Fragment>
              )
            );
          })}
          {personality && (
            <>
              <GroupRow label="Personality disorders" visits={visits} />
              <PersonalityRows
                row={personality}
                visits={visits}
                open={open.has("schizotypal")}
                onToggle={() => toggle("schizotypal")}
              />
            </>
          )}
        </VisitTable>
      </section>

      {visits.length > 0 && (
        <section className="space-y-2">
          <Heading
            title="Psychotic symptoms"
            text="Asked as “have you ever”, whether or not they lead to a diagnosis (module B)."
          >
            {nAbsent > 0 && (
              <Toggle
                label={`Show all ${nSymptoms} symptoms (${nAbsent} absent or not assessed)`}
                checked={allSymptoms}
                onChange={setAllSymptoms}
              />
            )}
          </Heading>
          <VisitTable visits={visits} label="Symptom">
            {symptomGroups.length === 0 && <NoneRow visits={visits}>No symptom is coded subthreshold or threshold.</NoneRow>}
            {symptomGroups.map((g) => (
              <Fragment key={g.key}>
                <GroupRow label={g.label} visits={visits} />
                {g.rows.map((r) => (
                  <RatingCells key={r.field} row={r} visits={visits} question={questions[r.field]} />
                ))}
              </Fragment>
            ))}
          </VisitTable>
        </section>
      )}
    </div>
  );
}

function Heading({ title, text, legend, children }: { title: string; text: string; legend?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-xs text-muted-foreground">{text}</p>
      {legend}
      <div className="ml-auto text-xs">{children}</div>
    </div>
  );
}

/* --------------------------------------------------------------- diagnoses */

function DiagnosisRows({
  row,
  visits,
  open,
  onToggle,
}: {
  row: DiagnosisRow;
  visits: VisitColumn[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr>
        <RowName label={row.label} open={open} onToggle={row.sections.length > 0 ? onToggle : undefined} />
        {visits.map((v, i) => {
          const outcome = row.outcomes[i];
          return outcome ? <OutcomeCell key={v.event} row={row} outcome={outcome} visit={v} /> : <MissingCell key={v.event} />;
        })}
      </tr>
      {open && row.sections.map((s) => <SectionBlock key={s.title} section={s} visits={visits} />)}
    </>
  );
}

function OutcomeCell({ row, outcome: o, visit }: { row: DiagnosisRow; outcome: VisitOutcome; visit: VisitColumn }) {
  const kind = markOf(o);
  const second = outcomeDetails(o);
  const text = outcomeText(row, o);
  const met = o.state === "met";
  return (
    <td className={CELL} style={{ background: kind ? TINTS[kind] : undefined }}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link href={fieldHref(visit, o.field)} prefetch={false} className={cn(CELL_LINK, "py-2")}>
            <span className={cn("flex items-center gap-1.5", met ? "font-medium" : "text-muted-foreground")}>
              {kind && <DiagnosisMark kind={kind} />}
              {text}
            </span>
            {o.metEarlier && (
              <span className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
                <DiagnosisMark kind="earlier" />
                Met at {eventLabel(o.metEarlier)}
              </span>
            )}
            {second && <span className="mt-0.5 block pl-4.5 text-muted-foreground">{second}</span>}
          </Link>
        </TooltipTrigger>
        <OutcomeCard diagnosis={row} outcome={o} event={visit.event} />
      </Tooltip>
    </td>
  );
}

/* ---------------------------------------------------------------- criteria */

function SectionBlock({ section, visits }: { section: SectionRows; visits: VisitColumn[] }) {
  return (
    <>
      <tr className="bg-muted/25">
        <th scope="row" className={SECTION_NAME}>
          {section.title}
        </th>
        {visits.map((v, i) =>
          v.missing ? (
            <MissingCell key={v.event} />
          ) : (
            <td key={v.event} className={cn(CELL, "px-2.5 py-1.5 tabular-nums")}>
              {section.counts[i] && <Count count={section.counts[i]} noun={section.noun} />}
            </td>
          ),
        )}
      </tr>
      {section.rows.map((r) => (
        <RatingCells key={r.field} row={r} visits={visits} indent />
      ))}
    </>
  );
}

function Count({ count: { n, of, needed, formTotal }, noun }: { count: SectionCount; noun: string | null }) {
  return (
    <span title={formTotal === null ? undefined : `The form’s own total is ${formTotal}, which doesn’t match its items`}>
      <span className="font-medium">
        {n} of {of}
      </span>{" "}
      <span className="text-muted-foreground">
        {noun}, needs {needed}
        {formTotal !== null && ` (form says ${formTotal})`}
      </span>
    </span>
  );
}

function RatingCells({
  row,
  visits,
  question,
  indent,
}: {
  row: RatingRow;
  visits: VisitColumn[];
  question?: string;
  indent?: boolean;
}) {
  return (
    <tr>
      <th scope="row" className={cn(FIRST, "py-1.5", indent && "pl-6 text-muted-foreground")}>
        {question ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="cursor-help rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {row.label}
              </span>
            </TooltipTrigger>
            <TooltipCard className="max-w-96 whitespace-pre-line">{question}</TooltipCard>
          </Tooltip>
        ) : (
          row.label
        )}
      </th>
      {visits.map((v, i) =>
        v.missing ? (
          <MissingCell key={v.event} />
        ) : (
          <RatingCell key={v.event} rating={row.ratings[i]} field={row.field} visit={v} />
        ),
      )}
    </tr>
  );
}

function RatingCell({ rating, field, visit }: { rating: Rating | null; field: string; visit: VisitColumn }) {
  if (!rating)
    return (
      <td className={cn(CELL, "px-2.5 py-1.5 text-muted-foreground/50")} title="Not assessed">
        ·
      </td>
    );
  return (
    <td className={CELL}>
      <Link href={fieldHref(visit, field)} prefetch={false} title={field} className={cn(CELL_LINK, "py-1.5")}>
        <span className={cn("flex items-center gap-1.5", rating === "absent" && "text-muted-foreground")}>
          <RatingMark rating={rating} />
          {RATING_LABELS[rating]}
        </span>
      </Link>
    </td>
  );
}
