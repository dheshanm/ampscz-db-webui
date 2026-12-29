"use client";

import { ChevronRight } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import Link from "@/components/nav/app-link";
import { Toggle } from "@/components/form-view/form-toolbar";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel } from "@/lib/events";
import { formatStudyDay } from "@/lib/medications";
import { type DiagnosisGroup, GROUP_LABELS } from "@/lib/scid/catalog";
import type { Rating, SectionCount } from "@/lib/scid/evaluate";
import type { VisitOutcome } from "@/lib/scid/history";
import { type DiagnosisRow, isNotable, type RatingRow, type SectionRows, type SymptomRows } from "@/lib/scid/table";
import { cn } from "@/lib/utils";
import { ScidLegend } from "./legend";
import { DiagnosisMark, type DiagnosisMarkKind, markOf, MISSING_FILL, RATING_LABELS, RatingMark } from "./marks";
import { useDiagnosesParams } from "./use-diagnoses-params";

export interface VisitColumn {
  event: string;
  date: string | null;
  /** Study day of the interview. */
  day: number | null;
  missing: string | null;
  /** The form at this visit. */
  href: string;
}

const GROUPS = Object.keys(GROUP_LABELS) as DiagnosisGroup[];

const FIRST = "sticky left-0 z-10 border-b bg-background px-3 text-left font-normal";
const CELL = "border-b border-l p-0 align-top";
const CELL_LINK =
  "block h-full px-2.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** A link to one variable of a visit's form. */
const fieldHref = (visit: VisitColumn, field: string) =>
  `${visit.href}${visit.href.includes("?") ? "&" : "?"}${new URLSearchParams({ field })}`;

export function Diagnoses({
  visits,
  diagnoses,
  symptoms,
  questions,
}: {
  visits: VisitColumn[];
  diagnoses: DiagnosisRow[];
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
  const ratings = new Set(
    [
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
          {nHidden > 0 && (
            <Toggle
              label={`Show all diagnoses (${nHidden} not met or not assessed)`}
              checked={allDiagnoses}
              onChange={setAllDiagnoses}
            />
          )}
        </Heading>
        <VisitTable visits={visits} label="Diagnosis">
          {shown.length === 0 && <NoneRow visits={visits}>No diagnosis is met at any SCID of this subject.</NoneRow>}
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
        </VisitTable>
      </section>

      <section className="space-y-2">
        <Heading title="Psychotic symptoms" text="Asked as “have you ever”, whether or not they lead to a diagnosis (module B).">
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

function VisitTable({ visits, label, children }: { visits: VisitColumn[]; label: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      {/* h-px: lets the links fill their cells */}
      <table
        className="h-px w-full table-fixed border-separate border-spacing-0 text-xs [&_tbody_tr:last-child>*]:border-b-0"
        style={{ minWidth: `${14 + visits.length * 10}rem` }}
      >
        {/* Fixed widths: the visits line up in both tables */}
        <colgroup>
          <col className="w-56 lg:w-64" />
          {visits.map((v) => (
            <col key={v.event} />
          ))}
        </colgroup>
        <thead>
          <tr className="align-top">
            <th scope="col" className={cn(FIRST, "py-2 font-medium")}>
              {label}
            </th>
            {visits.map((v) => (
              <th key={v.event} scope="col" className={cn(CELL, "px-2.5 py-2 text-left font-normal")}>
                <Link href={v.href} className="text-sm font-medium hover:underline" title={`Open the form: ${v.event}`}>
                  {eventLabel(v.event)}
                </Link>
                <div className="text-muted-foreground tabular-nums">
                  {v.date ?? "No date"}
                  {v.day !== null && ` · ${formatStudyDay(v.day)}`}
                </div>
                {v.missing && <div className="mt-0.5 font-medium">No SCID: {v.missing}</div>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function GroupRow({ label, visits }: { label: string; visits: VisitColumn[] }) {
  return (
    <tr>
      <th
        scope="rowgroup"
        colSpan={visits.length + 1}
        className="border-b bg-muted/60 px-3 py-1 text-left text-[11px] font-medium text-muted-foreground"
      >
        {/* Stays in view while the visits scroll */}
        <span className="sticky left-3">{label}</span>
      </th>
    </tr>
  );
}

function NoneRow({ visits, children }: { visits: VisitColumn[]; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={visits.length + 1} className="px-3 py-6 text-center text-sm text-muted-foreground">
        {children}
      </td>
    </tr>
  );
}

const MissingCell = () => <td className={CELL} style={MISSING_FILL} aria-label="No SCID" />;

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
  const canOpen = row.sections.length > 0;
  return (
    <>
      <tr>
        <th scope="row" className={cn(FIRST, "py-0 align-top")}>
          {canOpen ? (
            <button
              type="button"
              aria-expanded={open}
              onClick={onToggle}
              className="-ml-1.5 flex w-full cursor-pointer items-center gap-1 rounded-sm py-2 text-left text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronRight
                aria-hidden
                className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")}
              />
              {row.label}
            </button>
          ) : (
            <span className="block py-2 pl-3 text-sm font-medium">{row.label}</span>
          )}
        </th>
        {visits.map((v, i) => {
          const outcome = row.outcomes[i];
          return outcome ? <OutcomeCell key={v.event} row={row} outcome={outcome} visit={v} /> : <MissingCell key={v.event} />;
        })}
      </tr>
      {open && row.sections.map((s) => <SectionBlock key={s.title} section={s} visits={visits} />)}
    </>
  );
}

const TINTS: Partial<Record<DiagnosisMarkKind, string>> = {
  current: "color-mix(in oklab, var(--viz-1) 14%, transparent)",
  past: "color-mix(in oklab, var(--viz-1) 5%, transparent)",
};

/** In a few words; what "current" means for the diagnosis is in the tooltip. */
function outcomeText({ group }: DiagnosisRow, o: VisitOutcome): string {
  switch (o.state) {
    case "met":
      if (group === "substance") return o.time === "current" ? "Past year" : "Earlier";
      return o.time === "current" ? "Current" : o.time === "past" ? "Past" : "Met";
    case "unclear":
      return "Unclear";
    case "notMet":
      return o.partial ? "Not in the past year" : "Not met";
    default:
      return "Not assessed";
  }
}

function secondLine(row: DiagnosisRow, o: VisitOutcome): string | null {
  const count = o.state === "met" && o.count ? [`${o.count.n} of ${o.count.of} criteria`] : [];
  return [...count, ...o.details].join(" · ") || null;
}

function OutcomeCell({ row, outcome: o, visit }: { row: DiagnosisRow; outcome: VisitOutcome; visit: VisitColumn }) {
  const kind = markOf(o);
  const second = secondLine(row, o);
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
        <TooltipCard className="max-w-72 space-y-1">
          <div className="font-medium">
            {row.label} · {eventLabel(visit.event)}
          </div>
          {met && (
            <div>
              Met.{" "}
              {o.time === null
                ? "The form doesn’t say whether it is current."
                : `${o.time === "current" ? row.current : row.past}.`}
            </div>
          )}
          {o.state === "notAssessed" && <div>Nothing recorded at this visit settles it.</div>}
          {o.state === "notMet" && (
            <div>{o.partial ? `Not met in the ${row.current.toLowerCase()}; the time before wasn’t assessed.` : "Not met."}</div>
          )}
          {o.reason && <div>{o.reason}</div>}
          {o.metEarlier && (
            <div>
              Met at {eventLabel(o.metEarlier)}. Later SCIDs ask for updates since the last one, so earlier episodes may not have
              been asked about again.
            </div>
          )}
          {second && met && <div className="text-muted-foreground">{second}</div>}
          <div className="font-mono text-[11px] text-muted-foreground">{o.field}</div>
        </TooltipCard>
      </Tooltip>
    </td>
  );
}

/* ---------------------------------------------------------------- criteria */

function SectionBlock({ section, visits }: { section: SectionRows; visits: VisitColumn[] }) {
  return (
    <>
      <tr className="bg-muted/25">
        <th
          scope="row"
          className={cn(FIRST, "bg-[color-mix(in_oklab,var(--muted)_25%,var(--background))] py-1.5 pl-6 font-medium")}
        >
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
