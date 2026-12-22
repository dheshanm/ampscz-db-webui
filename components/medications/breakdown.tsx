"use client";

import { Fragment } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fmtNum } from "@/lib/format";
import {
  causeText,
  type Contribution,
  drugName,
  type ExposureMeasures,
  firstUses,
  groupByDrug,
  type Measure,
  type Reason,
  reasonTexts,
  type Use,
} from "@/lib/medication-exposure";
import { cleanMedDate, isIntermittent } from "@/lib/medications";
import { cn } from "@/lib/utils";
import { TOOLTIP_WARN } from "./gaps";

const KNOWN_NOTE = "Only days with a known state, dose and (for taken) compliance. Not the derived measure, which is NA.";

/** Equivalent mg. A small contribution must not show as 0. */
const fmtAmount = (n: number) =>
  n.toLocaleString("en-US", n !== 0 && Math.abs(n) < 1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 1 });
const fmtFactor = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 4 });
const fmtDays = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "day" : "days"}`;

/** Makes a value the trigger of a tooltip that explains it. Adds no height: the panel must not move. */
export function BreakdownTooltip({
  title,
  when,
  unit,
  reasons,
  className,
  trigger,
  children,
}: {
  title: string;
  when: string;
  unit?: string;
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
      <TooltipContent className="max-w-[min(28rem,calc(100vw-1rem))] text-xs" collisionPadding={8}>
        {/* Single block child: TooltipContent is inline-flex. It scrolls instead of the content, which would clip the arrow. */}
        <div className="max-h-[calc(var(--radix-tooltip-content-available-height)-1rem)] min-w-52 space-y-1.5 overflow-y-auto">
          <div>
            <div>
              <span className="font-medium">{title}</span> <span className="opacity-70">· {when}</span>
            </div>
            {unit && <div className="opacity-70">{unit}</div>}
          </div>
          {reasons.length > 0 && (
            <div>
              <div className={TOOLTIP_WARN}>Not available</div>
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

const GRID = "grid items-baseline gap-x-3 gap-y-0.5 border-t border-background/25 pt-1.5";
const NUM = "text-right whitespace-nowrap tabular-nums";

const isReplaced = (c: Contribution) => c.days !== c.span;

/** The dates of a record, and how many of them count if a later record of the drug takes over. */
function Period({ c }: { c: Contribution }) {
  const dates =
    c.period === null ? "undated" : c.period.start === c.period.end ? c.period.start : `${c.period.start} – ${c.period.end}`;
  return (
    <div className="tabular-nums">
      {dates}
      {isReplaced(c) && ` · ${c.days} of ${fmtDays(c.span)}*`}
    </div>
  );
}

function ReplacedNote({ contributions }: { contributions: Contribution[] }) {
  if (!contributions.some(isReplaced)) return null;
  return <div className="opacity-70">* A later record of the same drug replaces the other days.</div>;
}

/** "100 mg/day × 0.02667 × 80% × 30 days", "?" for what is missing. `cumulative`: over the days, not for one day. */
function Working({ c, kind, cumulative }: { c: Contribution; kind: "prescribed" | "taken"; cumulative: boolean }) {
  const cause = c[`${kind}Cause`];
  const prn = isIntermittent(c.med);
  return (
    <div className="pl-2 opacity-80">
      {cumulative && <Period c={c} />}
      {c.mgPerDay !== null && prn && (
        <div className="tabular-nums">
          {fmtNum(c.med.dosage!)} mg × {fmtNum(c.med.frequencyPerMonth!)}/mo ÷ 30.44 = {fmtFactor(c.mgPerDay)} mg/day
        </div>
      )}
      {c.days > 0 && (
        <div className="tabular-nums">
          {[
            c.mgPerDay === null ? "? mg/day" : `${fmtFactor(c.mgPerDay)} mg/day`,
            c.mgPerDay !== null && (c.factor === null ? "?" : fmtFactor(c.factor)),
            kind === "taken" && !prn && (c.compliance === null ? "?%" : `${fmtNum(c.compliance)}%`),
            cumulative && fmtDays(c.days),
          ]
            .filter(Boolean)
            .join(" × ")}
        </div>
      )}
      {cause && <div className={TOOLTIP_WARN}>{causeText(cause, c.med)}</div>}
    </div>
  );
}

/** What each drug adds to a dose measure, with the calculation per record. */
export function DoseBreakdown({
  contributions,
  kind,
  cumulative,
  measure,
  known,
}: {
  contributions: Contribution[];
  kind: "prescribed" | "taken";
  cumulative: boolean;
  measure: Measure;
  /** The documented part, for an NA. */
  known: number | null;
}) {
  if (contributions.length === 0) return null;
  const groups = groupByDrug(contributions, kind);
  const isNa = measure.value === null;
  const total = measure.value ?? known;
  // A share says nothing when only one amount is known.
  const shares = groups.filter((g) => g.amount !== null).length > 1 && total !== null && total > 0;
  return (
    <>
      <div className={cn(GRID, "grid-cols-[1fr_auto_auto]")}>
        {groups.map((g, i) => (
          <Fragment key={g.medId}>
            <span className={cn("font-medium", i > 0 && "mt-1.5")}>{drugName(g.records[0].med)}</span>
            <span className={cn(NUM, "font-medium")}>{g.amount === null ? "?" : `${fmtAmount(g.amount)} mg`}</span>
            <span className={cn(NUM, "opacity-70")}>{shares && g.amount !== null && `${Math.round((g.amount / total) * 100)}%`}</span>
            {g.records.map((c) => (
              <Fragment key={`${c.med.sourceForm}:${c.med.medIdx}`}>
                <Working c={c} kind={kind} cumulative={cumulative} />
                <span className={cn(NUM, "self-end opacity-70")}>
                  {g.records.length > 1 && c.days > 0 && (c[kind] === null ? "?" : fmtAmount(c[kind]))}
                </span>
                <span />
              </Fragment>
            ))}
          </Fragment>
        ))}
      </div>
      {(isNa || groups.length > 1) && (
        <div className={cn(GRID, "grid-cols-[1fr_auto]")}>
          <span className="font-medium">{isNa ? "Known part" : "Total"}</span>
          <span className={cn(NUM, "font-medium")}>{total === null ? "none" : `${fmtAmount(total)} mg`}</span>
        </div>
      )}
      {cumulative && <ReplacedNote contributions={contributions} />}
      {isNa && total !== null && (
        <div className="opacity-70">
          {KNOWN_NOTE}
          {shares && " The percentages are shares of it."}
        </div>
      )}
    </>
  );
}

/** Days per drug. Unlike doses, days of different drugs don't add up: each day counts once. */
export function DaysBreakdown({ contributions, measure, known }: { contributions: Contribution[]; measure: Measure; known: number }) {
  if (contributions.length === 0) return null;
  const groups = groupByDrug(contributions, "days");
  const isNa = measure.value === null;
  const total = measure.value ?? known;
  const overlap = groups.reduce((sum, g) => sum + g.days, 0) - total;
  return (
    <>
      <div className={cn(GRID, "grid-cols-[1fr_auto]")}>
        {groups.map((g, i) => (
          <Fragment key={g.medId}>
            <span className={cn("font-medium", i > 0 && "mt-1.5")}>{drugName(g.records[0].med)}</span>
            <span className={cn(NUM, "font-medium")}>{fmtDays(g.days)}</span>
            {g.records.map((c) => (
              <Fragment key={`${c.med.sourceForm}:${c.med.medIdx}`}>
                <div className="pl-2 opacity-80">
                  <Period c={c} />
                </div>
                <span className={cn(NUM, "opacity-70")}>{g.records.length > 1 && c.days}</span>
              </Fragment>
            ))}
          </Fragment>
        ))}
      </div>
      {(isNa || groups.length > 1) && (
        <div className={cn(GRID, "grid-cols-[1fr_auto]")}>
          {overlap > 0 && (
            <>
              <span className="opacity-80">Overlap between drugs, counted once</span>
              <span className={cn(NUM, "opacity-80")}>−{fmtDays(overlap)}</span>
            </>
          )}
          <span className="font-medium">{isNa ? "Known part" : "Total"}</span>
          <span className={cn(NUM, "font-medium")}>{fmtDays(total)}</span>
        </div>
      )}
      <ReplacedNote contributions={contributions} />
      {contributions.some((c) => isIntermittent(c.med)) && (
        <div className="opacity-70">Intermittent use counts the whole period, not the days with an intake.</div>
      )}
    </>
  );
}

function periodOfUse({ med, state }: Use): string {
  const start = cleanMedDate(med.start).date;
  const end = cleanMedDate(med.end).date;
  if (start && state.active) return `since ${start}`;
  if (state.cause) return `${causeText(state.cause, med)}${state.cause === "startUnknown" && end ? `, ended ${end}` : ""}`;
  return start ? `${start} – ${end}` : `undated, ${fmtDays(state.days ?? 0)}`;
}

function doseText(med: Use["med"]): string | null {
  if (med.dosage === null) return null;
  if (!isIntermittent(med)) return `${fmtNum(med.dosage)} mg/day`;
  return `${fmtNum(med.dosage)} mg${med.frequencyPerMonth === null ? ", intermittent" : ` × ${fmtNum(med.frequencyPerMonth)}/mo`}`;
}

/** Records with their dates. */
export function UseList({ label, uses, dose }: { label?: string; uses: Use[]; dose?: boolean }) {
  if (uses.length === 0) return null;
  return (
    <div className={cn(GRID, "grid-cols-[auto_1fr]")}>
      {label && <div className="col-span-2 opacity-70">{label}</div>}
      {uses.map((u) => (
        <Fragment key={`${u.med.sourceForm}:${u.med.medIdx}`}>
          <span className="font-medium">{drugName(u.med)}</span>
          <span className="tabular-nums opacity-80">{[dose && doseText(u.med), periodOfUse(u)].filter(Boolean).join(" · ")}</span>
        </Fragment>
      ))}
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
