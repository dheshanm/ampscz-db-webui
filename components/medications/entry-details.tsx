import { fmtNum } from "@/lib/format";
import { isInconclusive } from "@/lib/medication-exposure";
import {
  affectsDoseMeasures,
  type CleanDate,
  effectiveDailyDose,
  type FieldState,
  fieldStates,
  formatStudyDay,
  indicationText,
  isIntermittent,
  studyDay,
  type TimelineRow,
} from "@/lib/medications";
import { cn } from "@/lib/utils";
import { FieldCell, isUnknownMed, MissingChip } from "./gaps";

/** Code first: the names of the special codes are long and get truncated. */
export const rowName = (r: TimelineRow) => (isUnknownMed(r) ? `${r.med.medId}: ${r.med.medName}` : r.med.medName);

export function medUseLabel(r: TimelineRow, useLabels: Record<string, string>): string | null {
  if (fieldStates(r.med).use === "missing") return null;
  return r.med.use === 1 ? "daily" : r.med.use === 2 ? "intermittent" : (useLabels[String(r.med.use)] ?? String(r.med.use));
}

export function dateText(d: CleanDate, consent: string | null): string {
  if (d.date) return consent ? `${d.date} (${formatStudyDay(studyDay(d.date, consent))})` : d.date;
  if (d.reason) return `unknown: ${d.reason}, recorded as ${d.raw}`;
  return "unknown";
}

/** Dose and compliance as shown in the columns. Empty when not known. */
export const doseText = (r: TimelineRow) => (r.med.dosage === null ? "" : `${fmtNum(r.med.dosage)} mg`);
const fmtAverage = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 3 });
export const complianceText = (r: TimelineRow) => (r.med.compliance === null ? "" : `${fmtNum(r.med.compliance)}%`);

/** The dose; for intermittent use this is the dose per intake, so its frequency goes with it. */
export function DoseCell({ row: r, inline }: { row: TimelineRow; inline?: boolean }) {
  const f = fieldStates(r.med);
  const strong = affectsDoseMeasures(r.med);
  const Tag = inline ? "span" : "div";
  return (
    <>
      <FieldCell label="Dose" value={doseText(r)} state={f.dose} strong={strong} />
      {isIntermittent(r.med) && (
        <Tag
          className={cn("whitespace-nowrap text-muted-foreground tabular-nums", inline ? "ml-1" : "text-[11px] leading-tight")}
        >
          × {f.frequency === "known" ? r.med.frequencyPerMonth : <MissingChip label="Frequency" strong={strong} />}/mo
        </Tag>
      )}
    </>
  );
}

interface Detail {
  label: string;
  value: string;
  state: FieldState;
}

/** What the entry does to the derived measures, if anything. */
function effectText(r: TimelineRow): string | null {
  if (isInconclusive(r.med)) return "Makes the cumulative totals NA from its start on";
  if (!affectsDoseMeasures(r.med)) return null;
  const f = fieldStates(r.med);
  if (f.dose === "missing") return "Without a dose, the prescribed and taken doses are NA";
  if (isIntermittent(r.med))
    return f.frequency === "missing" ? "Without a frequency, the prescribed and taken doses are NA" : null;
  if (f.compliance !== "known") return "Without compliance, the taken dose is NA";
  return null;
}

/** Every field is listed: one that is left out can't be told apart from one that is missing. */
export function details(r: TimelineRow, consent: string | null, useLabels: Record<string, string>): Detail[] {
  const m = r.med;
  const f = fieldStates(m);
  const field = (label: string, state: FieldState, value: () => string): Detail => ({
    label,
    state,
    value: state === "known" ? value() : state === "missing" ? "missing" : "not asked (intermittent use)",
  });
  const plain = (label: string, value: string): Detail => ({ label, value, state: "known" });
  const date = (label: string, d: CleanDate): Detail => ({
    label,
    value: dateText(d, consent),
    state: d.date ? "known" : "missing",
  });
  const indication = indicationText(m);

  const out = [
    plain("Class", m.medClass || "—"),
    field("Indication", indication ? "known" : "missing", () => indication ?? ""),
    field(isIntermittent(m) ? "Dose per intake" : "Dose", f.dose, () => doseText(r)),
    field("Use", f.use, () => useLabels[String(m.use)] ?? String(m.use)),
  ];
  // Only asked for intermittent use, where its absence says something.
  if (f.frequency !== "notAsked") out.push(field("Frequency", f.frequency, () => `${m.frequencyPerMonth} / month`));
  const { mg } = effectiveDailyDose(m);
  if (isIntermittent(m) && mg !== null) out.push(plain("Average", `${fmtAverage(mg)} mg / day (used for the dose measures)`));
  out.push(
    field("Compliance", f.compliance, () => complianceText(r)),
    date("Start", r.start),
    date(r.ongoing ? "Ongoing as of" : "End", r.end),
  );
  if (m.durationDays !== null)
    out.push(
      plain(
        "Duration",
        `${m.durationDays} days${m.durationSource && m.durationSource !== "dates" ? ` (from ${m.durationSource})` : ""}`,
      ),
    );
  const effect = effectText(r);
  if (effect) out.push(plain("Effect", effect));
  out.push(plain("Source", `${m.sourceForm} · med ${m.medIdx}`));
  return out;
}

/** Fields the dose measures are computed from. */
const MEASURE_FIELDS = new Set(["Dose", "Dose per intake", "Frequency", "Compliance", "Start", "End", "Ongoing as of"]);

/** All fields of an entry, and what is wrong with its dates. `warn`: warning text, readable on the background it is shown on. */
export function EntryDetails({ row: r, info, warn }: { row: TimelineRow; info: Detail[]; warn: string }) {
  const strong = affectsDoseMeasures(r.med);
  return (
    <>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5">
        {info.map((d) => (
          <div key={d.label} className="contents">
            <dt className="opacity-70">{d.label}</dt>
            <dd
              className={cn(
                "wrap-anywhere",
                d.state === "missing" && (strong && MEASURE_FIELDS.has(d.label) ? warn : "italic opacity-80"),
                d.state === "notAsked" && "opacity-60",
              )}
            >
              {d.value}
            </dd>
          </div>
        ))}
      </dl>
      {r.flags.map((f) => (
        <div key={f} className={cn("mt-1", warn)}>
          ⚠ {f}
        </div>
      ))}
    </>
  );
}
