import { SeverityMark } from "@/components/charts/severity";
import { Hint } from "@/components/hint";
import Link from "@/components/nav/app-link";
import { CELL, fieldHref, MissingCell } from "@/components/subject/visit-table";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel } from "@/lib/events";
import { psychsVar, type ScoreKey, type ScorePart, SCORES, symptomName } from "@/lib/psychs/catalog";
import { itemsOf, productOf } from "@/lib/psychs/evaluate";
import { cn } from "@/lib/utils";
import { isRated, type PsychsColumn, type RatedColumn, symptomHref } from "./column";
import { DETAIL_NAME, DETAIL_ROW, LINK, NotRated } from "./symptom-rows";

/** The rows of a total, for the arrow keys. */
export const scoreRowKeys = (score: ScoreKey, open: boolean): string[] => [
  score,
  ...((open && SCORES[score].parts) || []).map((p) => `${score}-${p.code}`),
];

const nameOf = (score: ScoreKey) => SCORES[score].label.replace(" total", "");

/** What a total is added up from, one row per item. The names are those of the other interview, not of the PSYCHS. */
export function ScoreItemRows({
  score,
  visits,
  cell,
}: {
  score: ScoreKey;
  visits: PsychsColumn[];
  /** Arrow keys: by the key of a row (scoreRowKeys) and the column. */
  cell: (row: string, column: number) => object;
}) {
  const { parts = [], groups, timesFrequency } = SCORES[score];
  return parts.map((part, item) => (
    <tr key={part.code} className={DETAIL_ROW}>
      <th scope="row" className={DETAIL_NAME}>
        <span className="mr-1 inline-block min-w-6.5 tabular-nums">{part.code}</span>
        <Hint
          card={
            <>
              <p className="font-medium">
                {nameOf(score)} {part.code} {part.label}
              </p>
              <p>
                {timesFrequency ? "Severity × frequency, 0 to 36" : "Severity, 0 to 6"}, in the past month
                {groups[item].length > 1 && ". The highest of these symptoms counts"}. In the PSYCHS:
              </p>
              <ul>
                {groups[item].map((n) => (
                  <li key={n}>{symptomName(n)}</li>
                ))}
              </ul>
            </>
          }
        >
          {part.label}
        </Hint>
      </th>
      {visits.map((v, i) => {
        const props = cell(`${score}-${part.code}`, i);
        return isRated(v) ? (
          <ItemCell key={v.event} score={score} item={item} part={part} visit={v} cell={props} />
        ) : (
          <MissingCell key={v.event} what="PSYCHS" {...props} />
        );
      })}
    </tr>
  ));
}

function ItemCell({
  score,
  item,
  part,
  visit,
  cell,
}: {
  score: ScoreKey;
  item: number;
  part: ScorePart;
  visit: RatedColumn;
  cell: object;
}) {
  const { groups, timesFrequency } = SCORES[score];
  const { ratings, version } = visit.result;
  const { value, from } = itemsOf(ratings, score)[item];
  const max = timesFrequency ? 36 : 6;
  const title = `${nameOf(score)} ${part.code} ${part.label}`;
  const n = from[0] ?? groups[item][0];
  const by = from.length > 0 ? `, from ${from.map(symptomName).join(" and ")}` : "";
  return (
    <td className={cn(CELL, "p-px")}>
      {/* The card covers other cells, so it must not stay open under a pointer on its way to them. */}
      <Tooltip disableHoverableContent>
        <TooltipTrigger asChild>
          <Link
            {...cell}
            href={fieldHref(symptomHref(visit, n), psychsVar(version, `${n}d1`))}
            prefetch={false}
            aria-label={`${title}, ${eventLabel(visit.event)}: ${value === null ? "not rated completely" : `${value} of ${max}${by}`}`}
            className={cn(LINK, "h-7")}
          >
            {value === null ? (
              <NotRated />
            ) : timesFrequency ? (
              <ProductMark value={value} max={max} />
            ) : (
              <SeverityMark value={value} className="h-full" />
            )}
          </Link>
        </TooltipTrigger>
        <TooltipCard className="max-w-80 space-y-1.5">
          <div className="font-medium">
            {title} · {eventLabel(visit.event)}
          </div>
          <table className="w-full">
            <thead className="text-muted-foreground">
              <tr>
                <th className="pr-4 text-left font-normal">In the PSYCHS</th>
                <th className="text-right font-normal">{timesFrequency ? "Severity × frequency" : "Severity"}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {groups[item].map((s) => {
                const { severity, frequency } = ratings[s - 1];
                const product = productOf(ratings[s - 1]);
                return (
                  <tr key={s} className={from.includes(s) ? "font-semibold" : "text-muted-foreground"}>
                    <td className="pr-4">{symptomName(s)}</td>
                    <td className="text-right">
                      {timesFrequency && severity !== 0
                        ? `${severity ?? "·"} × ${frequency ?? "·"}${product === null ? "" : ` = ${product}`}`
                        : (severity ?? "·")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="text-muted-foreground">
            {value === null
              ? "Not rated completely, so it has no value."
              : from.length > 0
                ? groups[item].length > 1 && "The highest one counts, in bold."
                : "None of it is present."}
          </div>
        </TooltipCard>
      </Tooltip>
    </td>
  );
}

/** Without a shade: the shades stand for a severity from 0 to 6. */
export function ProductMark({ value, max, className }: { value: number; max: number; className?: string }) {
  return (
    <span className={cn("flex h-full flex-col items-center justify-center gap-0.5 px-2 tabular-nums", className)}>
      <span className={cn("leading-4", value === 0 && "text-muted-foreground")}>{value}</span>
      <span aria-hidden className="h-1 w-full max-w-20 overflow-hidden rounded-full bg-(--viz-grid)">
        <span className="block h-full rounded-full bg-(--viz-1)" style={{ width: `${(value / max) * 100}%` }} />
      </span>
    </span>
  );
}
