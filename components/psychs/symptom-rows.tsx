import { Fragment, type ReactNode } from "react";
import { SeverityMark } from "@/components/charts/severity";
import Link from "@/components/nav/app-link";
import { CELL, fieldHref, FIRST, MissingCell, RowName } from "@/components/subject/visit-table";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel } from "@/lib/events";
import { CRITERIA, FREQUENCIES, psychsVar, type Symptom, symptomCode, symptomName } from "@/lib/psychs/catalog";
import { type Criterion, peakOf, type SymptomRating } from "@/lib/psychs/evaluate";
import { cn } from "@/lib/utils";
import { isRated, type PsychsColumn, type RatedColumn, symptomHref } from "./column";
import { CriterionCell } from "./criterion";
import { RatingCard, severityText, SymptomHint } from "./rating-card";

const textOf = (key: string) => CRITERIA.find((c) => c.key === key)!.text;

/** What a symptom opens to, after its frequency and its severity over a longer time. */
const RESULTS: { key: string; label: string; text: string; of: (r: SymptomRating) => Criterion }[] = [
  { key: "apss", label: "Attenuated positive (APSS)", text: textOf("apss"), of: (r) => r.apss },
  { key: "bips", label: "Brief intermittent psychotic (BIPS)", text: textOf("bips"), of: (r) => r.bips },
  { key: "psychosis", label: "Psychosis", text: textOf("psychosis"), of: (r) => r.psychosis },
];
const DETAILS = ["frequency", "longer", ...RESULTS.map((r) => r.key)];

/** The rows of a symptom, for the arrow keys. */
export const symptomRowKeys = (n: number, open: boolean) => [String(n), ...(open ? DETAILS.map((d) => `${n}-${d}`) : [])];

export const LINK =
  "block rounded-sm -outline-offset-2 outline-foreground/50 hover:outline-2 focus-visible:outline-2 focus-visible:outline-foreground";
export const DETAIL_ROW = "bg-muted/25";
export const DETAIL_NAME = cn(
  FIRST,
  "bg-[color-mix(in_oklab,var(--muted)_25%,var(--background))] py-1.5 pl-7 text-muted-foreground",
);

export function SymptomRows({
  symptom: s,
  visits,
  open,
  onToggle,
  cell,
}: {
  symptom: Symptom;
  visits: PsychsColumn[];
  open: boolean;
  onToggle: () => void;
  /** Arrow keys: by the key of a row (symptomRowKeys) and the column. */
  cell: (row: string, column: number) => object;
}) {
  const cells = (row: string, render: (visit: RatedColumn, cell: object) => ReactNode) =>
    visits.map((v, i) =>
      isRated(v) ? (
        <Fragment key={v.event}>{render(v, cell(row, i))}</Fragment>
      ) : (
        <MissingCell key={v.event} what="PSYCHS" {...cell(row, i)} />
      ),
    );
  return (
    <>
      <tr>
        <RowName
          code={symptomCode(s.n)}
          label={s.label}
          open={open}
          onToggle={onToggle}
          compact
          hint={<SymptomHint symptom={s} />}
        />
        {cells(String(s.n), (v, c) => (
          <SeverityCell symptom={s} visit={v} cell={c} />
        ))}
      </tr>
      {open && (
        <>
          <tr className={DETAIL_ROW}>
            <th scope="row" className={DETAIL_NAME}>
              Frequency, 0–6
            </th>
            {cells(`${s.n}-frequency`, (v, c) => (
              <FrequencyCell symptom={s} visit={v} cell={c} />
            ))}
          </tr>
          <tr className={DETAIL_ROW}>
            <th scope="row" className={DETAIL_NAME}>
              Highest since the previous visit
            </th>
            {cells(`${s.n}-longer`, (v, c) => (
              <LongerCell symptom={s} visit={v} cell={c} />
            ))}
          </tr>
          {RESULTS.map((r) => (
            <tr key={r.key} className={DETAIL_ROW}>
              <th scope="row" className={DETAIL_NAME}>
                {r.label}
              </th>
              {cells(`${s.n}-${r.key}`, (v, c) => (
                <CriterionCell
                  title={`${symptomName(s.n)}: ${r.label}`}
                  text={r.text}
                  criterion={r.of(v.result.ratings[s.n - 1])}
                  isPsychosis={r.key === "psychosis"}
                  hasPhases
                  event={v.event}
                  href={symptomHref(v, s.n).href}
                  cell={c}
                />
              ))}
            </tr>
          ))}
        </>
      )}
    </>
  );
}

export const NotRated = () => <span className="flex h-full items-center justify-center text-muted-foreground">·</span>;

function SeverityCell({ symptom: s, visit, cell }: { symptom: Symptom; visit: RatedColumn; cell: object }) {
  const rating = visit.result.ratings[s.n - 1];
  const field = psychsVar(visit.result.version, `${s.n}d1`);
  const peak = peakOf(rating);
  const { severity } = rating;
  return (
    <td className={cn(CELL, "p-px")}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            {...cell}
            href={fieldHref(symptomHref(visit, s.n), field)}
            prefetch={false}
            aria-label={`${symptomName(s.n)}, ${eventLabel(visit.event)}: ${severity === null ? "not rated" : severityText(severity)}${peak === null ? "" : `, ${peak} since the previous visit`}`}
            className={cn(LINK, "h-7")}
          >
            {severity === null ? <NotRated /> : <SeverityMark value={severity} peak={peak} className="h-full" />}
          </Link>
        </TooltipTrigger>
        <RatingCard symptom={s} rating={visit.result.ratings[s.n - 1]} event={visit.event} field={field} />
      </Tooltip>
    </td>
  );
}

function FrequencyCell({ symptom: s, visit, cell }: { symptom: Symptom; visit: RatedColumn; cell: object }) {
  const { frequency } = visit.result.ratings[s.n - 1];
  const field = psychsVar(visit.result.version, `${s.n}d2`);
  const text = frequency === null ? "not rated" : `${frequency} – ${FREQUENCIES[frequency]}`;
  return (
    <td className={cn(CELL, "p-px")}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            {...cell}
            href={fieldHref(symptomHref(visit, s.n), field)}
            prefetch={false}
            aria-label={`Frequency of ${symptomName(s.n)}, ${eventLabel(visit.event)}: ${text}`}
            className={cn(LINK, "h-7")}
          >
            {/* Without a shade: the shades stand for severity. */}
            {frequency === null ? (
              <NotRated />
            ) : (
              <span
                className={cn("flex h-full items-center justify-center tabular-nums", frequency === 0 && "text-muted-foreground")}
              >
                {frequency}
              </span>
            )}
          </Link>
        </TooltipTrigger>
        <RatingCard symptom={s} rating={visit.result.ratings[s.n - 1]} event={visit.event} field={field} />
      </Tooltip>
    </td>
  );
}

/** At screening there is no previous visit: the past year and ever instead, both named in the cell. */
function LongerCell({ symptom: s, visit, cell }: { symptom: Symptom; visit: RatedColumn; cell: object }) {
  const { sinceLast, lifetime, pastYear } = visit.result.ratings[s.n - 1];
  const items: { part: string; value: number | null; name?: string }[] =
    visit.result.version === "screening"
      ? [
          { part: "a1", value: lifetime, name: "Ever" },
          { part: "b0", value: pastYear, name: "Past year" },
        ]
      : [{ part: "c1", value: sinceLast }];
  return (
    <td className={cn(CELL, "p-px")}>
      <div className="flex gap-px">
        {items.map(({ part, value, name }, i) => {
          const field = psychsVar(visit.result.version, `${s.n}${part}`);
          return (
            <Tooltip key={part}>
              <TooltipTrigger asChild>
                <Link
                  // One stop per cell for the arrow keys: the card has both values.
                  {...(i === 0 ? cell : { tabIndex: -1 })}
                  href={fieldHref(symptomHref(visit, s.n), field)}
                  prefetch={false}
                  aria-label={`${symptomName(s.n)}, ${eventLabel(visit.event)}, ${name ?? "since the previous visit"}: ${value === null ? "not rated" : severityText(value)}`}
                  className={cn(LINK, "min-w-0 flex-1", name ? "pb-0.5" : "h-7")}
                >
                  {value === null ? <NotRated /> : <SeverityMark value={value} className={name ? "h-5" : "h-full"} />}
                  {name && <span className="block truncate text-center text-[10px] text-muted-foreground">{name}</span>}
                </Link>
              </TooltipTrigger>
              <RatingCard symptom={s} rating={visit.result.ratings[s.n - 1]} event={visit.event} field={field} />
            </Tooltip>
          );
        })}
      </div>
    </td>
  );
}
