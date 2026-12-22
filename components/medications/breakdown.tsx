"use client";

import { Fragment } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fmtNum } from "@/lib/format";
import {
  causeText,
  type Contribution,
  dosePeriods,
  drugName,
  type ExposureMeasures,
  firstUses,
  groupByDrug,
  isReplaced,
  type Measure,
  type Reason,
  reasonTexts,
  type Use,
} from "@/lib/medication-exposure";
import { cleanMedDate, formatDay, formatPeriod, isIntermittent } from "@/lib/medications";
import { cn } from "@/lib/utils";
import { MissingChip, NotAsked } from "./gaps";

type Kind = "prescribed" | "taken";

/** Equivalent mg, with one decimal so that a column lines up. A small amount must not show as 0. */
const fmtAmount = (n: number) =>
  n.toLocaleString(
    "en-US",
    n !== 0 && Math.abs(n) < 1 ? { maximumSignificantDigits: 3 } : { minimumFractionDigits: 1, maximumFractionDigits: 1 },
  );
const fmtFactor = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 4 });
const fmtDays = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "day" : "days"}`;
const recordKey = (med: Use["med"]) => `${med.sourceForm}:${med.medIdx}`;

const WARN = "text-amber-700 dark:text-amber-400";

/* ------------------------------------------------------------------ card */

/** Makes a value the trigger of a tooltip that explains it. Adds no height: the panel must not move. */
export function BreakdownTooltip({
  title,
  when,
  unit,
  color,
  reasons,
  className,
  trigger,
  children,
}: {
  title: string;
  when: string;
  unit?: string;
  /** Color of the medication class, if it is about one. */
  color?: string;
  /** Why the value is NA, if it is. */
  reasons: Reason[];
  className?: string;
  trigger: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex cursor-help items-baseline gap-x-1.5 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
            className,
          )}
        >
          {trigger}
        </button>
      </TooltipTrigger>
      {/* A light card, unlike the other tooltips: a table is hard to read on black. */}
      <TooltipContent
        className="max-w-[min(32rem,calc(100vw-1rem))] rounded-lg border bg-popover p-0 text-xs text-popover-foreground shadow-lg"
        sideOffset={6}
        collisionPadding={8}
        showArrow={false}
      >
        {/* Single block child: TooltipContent is inline-flex. */}
        <div className="max-h-(--radix-tooltip-content-available-height) min-w-56 space-y-2.5 overflow-auto p-3">
          <div>
            <div className="flex items-center gap-1.5 text-sm font-medium">
              {color && <span className="size-2.5 shrink-0 rounded-sm" style={{ background: color }} />}
              {title}
            </div>
            <div className="text-muted-foreground">{[when, unit].filter(Boolean).join(" · ")}</div>
          </div>
          {reasons.length > 0 && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5">
              <div className={cn("font-medium", WARN)}>Not available (NA)</div>
              <ul className="list-disc pl-4">
                {reasonTexts(reasons).map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          {children}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

/* ------------------------------------------------------------------ tables */

// Dates and headings wrap in a narrow window, so that the amounts stay in view.
const HEAD = "pb-1 align-bottom text-[11px] font-normal whitespace-normal text-muted-foreground sm:whitespace-nowrap";
const NUM = "pl-2 sm:pl-4 text-right whitespace-nowrap tabular-nums";
const GROUP = "border-t [&>tr>*]:py-0.5 [&>tr:first-child>*]:pt-1.5 [&:not(:last-child)>tr:last-child>*]:pb-1.5";
const DATES = "pl-3 text-left sm:whitespace-nowrap";

const Muted = ({ children }: { children: React.ReactNode }) => <div className="text-muted-foreground">{children}</div>;

/** Average for intermittent use, see IntakeNote. */
function DailyDose({ c }: { c: Contribution }) {
  return c.mgPerDay === null ? (
    <MissingChip label={c.prescribedCause === "missingFrequency" ? "Frequency" : "Dose"} strong />
  ) : (
    fmtFactor(c.mgPerDay)
  );
}

function Compliance({ c }: { c: Contribution }) {
  if (isIntermittent(c.med)) return <NotAsked label="Compliance" />;
  return c.compliance === null ? <MissingChip label="Compliance" strong /> : `${fmtNum(c.compliance)}%`;
}

const Amount = ({ value }: { value: number | null }) => (value === null ? <span className={WARN}>NA</span> : fmtAmount(value));

/** Where the average daily dose of intermittent use comes from. */
function IntakeNote({ c }: { c: Contribution }) {
  if (!isIntermittent(c.med) || c.med.dosage === null) return null;
  const dose = `${fmtNum(c.med.dosage)} mg`;
  return (
    <Muted>{c.mgPerDay === null ? `${dose} per intake, frequency missing` : `average of ${dose} × ${fmtNum(c.med.frequencyPerMonth!)}/month`}</Muted>
  );
}

const factorText = (c: Contribution) =>
  c.factor === null ? <span className={WARN}>no dose equivalent</span> : <>× {fmtFactor(c.factor)}</>;

function KnownNote({ show }: { show: boolean }) {
  return show ? <Muted>The known part leaves out whatever is missing. It is not the derived measure, which stays NA.</Muted> : null;
}

function ReplacedNote({ contributions }: { contributions: Contribution[] }) {
  const n = contributions.filter(isReplaced).length;
  if (n === 0) return null;
  return (
    <Muted>
      {n} {n === 1 ? "record" : "records"} not counted: replaced by later ones of the same drug.
    </Muted>
  );
}

/** What each drug adds to a cumulative dose, as a dose history. */
export function DoseBreakdown({
  contributions,
  kind,
  measure,
  known,
}: {
  contributions: Contribution[];
  kind: Kind;
  measure: Measure;
  /** The documented part, for an NA. */
  known: number | null;
}) {
  const groups = groupByDrug(contributions, kind);
  const isNa = measure.value === null;
  const total = measure.value ?? known;
  const share = shareOf(groups, total);
  const taken = kind === "taken";
  const span = taken ? 4 : 3;
  return (
    <>
      <table className="w-full">
        <thead>
          <tr>
            <th className={cn(HEAD, "text-left")}>Dates</th>
            <th className={cn(NUM, HEAD)}>mg/day</th>
            {taken && <th className={cn(NUM, HEAD)}>Compliance</th>}
            <th className={cn(NUM, HEAD)}>Days</th>
            <th className={cn(NUM, HEAD)}>Equivalent mg</th>
            {share && <th className={cn(NUM, HEAD)}>Share</th>}
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.medId} className={GROUP}>
            <tr>
              <th colSpan={span} scope="rowgroup" className="text-left font-medium">
                {drugName(g.records[0].med)}{" "}
                <span className="font-normal whitespace-nowrap text-muted-foreground tabular-nums">{factorText(g.records[0])}</span>
              </th>
              <td className={cn(NUM, "font-medium")}>
                <Amount value={g.amount} />
              </td>
              {share && <td className={cn(NUM, "text-muted-foreground")}>{share(g.amount)}</td>}
            </tr>
            {dosePeriods(g.records, kind).map(({ contribution: c, period, days, amount }) => (
              <tr key={`${recordKey(c.med)}:${period?.start}`} className="align-baseline">
                <td className={DATES}>
                  {period ? formatPeriod(period) : "undated"}
                  <IntakeNote c={c} />
                </td>
                <td className={NUM}>
                  <DailyDose c={c} />
                </td>
                {taken && (
                  <td className={NUM}>
                    <Compliance c={c} />
                  </td>
                )}
                <td className={NUM}>{days.toLocaleString("en-US")}</td>
                <td className={NUM}>
                  <Amount value={amount} />
                </td>
                {share && <td />}
              </tr>
            ))}
          </tbody>
        ))}
        {(isNa || groups.length > 1) && <TotalRow isNa={isNa} span={span} total={total === null ? "none" : fmtAmount(total)} extra={!!share} />}
      </table>
      <ReplacedNote contributions={contributions} />
      <KnownNote show={isNa && total !== null} />
    </>
  );
}

/** What each drug adds to the dose of one day: a single record per drug, so one row each. */
export function DayDoseBreakdown({
  contributions,
  kind,
  measure,
  known,
}: {
  contributions: Contribution[];
  kind: Kind;
  measure: Measure;
  known: number | null;
}) {
  const groups = groupByDrug(contributions, kind);
  const isNa = measure.value === null;
  const total = measure.value ?? known;
  const share = shareOf(groups, total);
  const taken = kind === "taken";
  return (
    <>
      <table className="w-full">
        <thead>
          <tr>
            <th className={cn(HEAD, "text-left")}>Medication</th>
            <th className={cn(NUM, HEAD)}>mg/day</th>
            <th className={cn(NUM, HEAD)}>Factor</th>
            {taken && <th className={cn(NUM, HEAD)}>Compliance</th>}
            <th className={cn(NUM, HEAD)}>Equivalent mg</th>
            {share && <th className={cn(NUM, HEAD)}>Share</th>}
          </tr>
        </thead>
        <tbody className={GROUP}>
          {groups.map(({ records: [c], amount }) => (
            <tr key={c.med.medId} className="align-baseline">
              <th className="text-left font-medium">
                {drugName(c.med)}
                <div className="font-normal">
                  <IntakeNote c={c} />
                </div>
              </th>
              <td className={NUM}>
                <DailyDose c={c} />
              </td>
              <td className={NUM}>{factorText(c)}</td>
              {taken && (
                <td className={NUM}>
                  <Compliance c={c} />
                </td>
              )}
              <td className={NUM}>
                <Amount value={amount} />
              </td>
              {share && <td className={cn(NUM, "text-muted-foreground")}>{share(amount)}</td>}
            </tr>
          ))}
        </tbody>
        {(isNa || groups.length > 1) && (
          <TotalRow isNa={isNa} span={taken ? 4 : 3} total={total === null ? "none" : fmtAmount(total)} extra={!!share} />
        )}
      </table>
      <KnownNote show={isNa && total !== null} />
    </>
  );
}

/** Formats the share of the total. null when shares say nothing: fewer than two known amounts. */
function shareOf(groups: { amount: number | null }[], total: number | null) {
  if (!total || groups.filter((g) => g.amount !== null).length < 2) return null;
  return (amount: number | null) => (amount === null ? "" : `${Math.round((amount / total) * 100)}%`);
}

function TotalRow({ isNa, span, total, extra }: { isNa: boolean; span: number; total: string; extra?: boolean }) {
  return (
    <tfoot className="border-t font-medium">
      <tr>
        <th colSpan={span} className="pt-1.5 text-left font-medium">
          {isNa ? "Known part" : "Total"}
        </th>
        <td className={cn(NUM, "pt-1.5")}>{total}</td>
        {extra && <td />}
      </tr>
    </tfoot>
  );
}

/** Days per drug. Unlike doses, days of different drugs don't add up: each day counts once. */
export function DaysBreakdown({ contributions, measure, known }: { contributions: Contribution[]; measure: Measure; known: number }) {
  const groups = groupByDrug(contributions, "days");
  const isNa = measure.value === null;
  const total = measure.value ?? known;
  const overlap = groups.reduce((sum, g) => sum + g.days, 0) - total;
  return (
    <>
      <table className="w-full">
        <thead>
          <tr>
            <th className={cn(HEAD, "text-left")}>Dates</th>
            <th className={cn(NUM, HEAD)}>Days</th>
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.medId} className={GROUP}>
            <tr>
              <th scope="rowgroup" className="text-left font-medium">
                {drugName(g.records[0].med)}
              </th>
              <td className={cn(NUM, "font-medium")}>{g.days.toLocaleString("en-US")}</td>
            </tr>
            {dosePeriods(g.records, "prescribed").map(({ contribution: c, period, days }) => (
              <tr key={`${recordKey(c.med)}:${period?.start}`}>
                <td className={DATES}>{period ? formatPeriod(period) : "undated"}</td>
                <td className={NUM}>{days.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        ))}
        {overlap > 0 && (
          <tbody className={cn(GROUP, "text-muted-foreground")}>
            <tr>
              <td>Overlap between drugs, counted once</td>
              <td className={NUM}>−{overlap.toLocaleString("en-US")}</td>
            </tr>
          </tbody>
        )}
        {(isNa || groups.length > 1) && <TotalRow isNa={isNa} span={1} total={total.toLocaleString("en-US")} />}
      </table>
      <ReplacedNote contributions={contributions} />
      {contributions.some((c) => isIntermittent(c.med)) && (
        <Muted>Intermittent use counts the whole period, not the days with an intake.</Muted>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ lists */

function periodOfUse({ med, state }: Use): string {
  const start = cleanMedDate(med.start).date;
  const end = cleanMedDate(med.end).date;
  if (start && state.active) return `since ${formatDay(start)}`;
  if (state.cause) return `${causeText(state.cause, med)}${state.cause === "startUnknown" && end ? `, ended ${formatDay(end)}` : ""}`;
  return start && end ? formatPeriod({ start, end }) : `undated, ${fmtDays(state.days ?? 0)}`;
}

function doseText(med: Use["med"]): string {
  if (med.dosage === null) return "dose missing";
  if (!isIntermittent(med)) return `${fmtNum(med.dosage)} mg/day`;
  return `${fmtNum(med.dosage)} mg${med.frequencyPerMonth === null ? ", intermittent" : ` × ${fmtNum(med.frequencyPerMonth)}/month`}`;
}

/** Records with their dates. */
export function UseList({ label, uses, dose }: { label?: string; uses: Use[]; dose?: boolean }) {
  if (uses.length === 0) return null;
  return (
    <div className="border-t pt-1.5">
      {label && <div className="mb-0.5 text-[11px] text-muted-foreground">{label}</div>}
      <div className={cn("grid gap-x-4 gap-y-0.5", dose ? "grid-cols-[auto_auto_1fr]" : "grid-cols-[auto_1fr]")}>
        {uses.map((u) => (
          <Fragment key={recordKey(u.med)}>
            <span className="font-medium">{drugName(u.med)}</span>
            {dose && <span className="text-right whitespace-nowrap tabular-nums">{doseText(u.med)}</span>}
            <span className="text-muted-foreground">{periodOfUse(u)}</span>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** The first psychotropic. Records without a start could be earlier. */
export function FirstUse({ uses }: { uses: ExposureMeasures["uses"] }) {
  const all = Object.values(uses).flat();
  const first = firstUses(uses);
  const unknown = all.filter((u) => cleanMedDate(u.med.start).date === null);
  return (
    <>
      <UseList label={unknown.length > 0 ? "First with a known start" : "First"} uses={first} />
      <UseList label={first.length > 0 ? "Start unknown, may be earlier" : "Start unknown"} uses={unknown} />
    </>
  );
}
