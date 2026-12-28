/**
 * Medication timeline logic (pure; no DB, no clock reads).
 *
 * Source: forms_derived.medication_data, built by
 * ampscz-formsdb/formsdb/runners/compute/compute_medication.py.
 */

/** One forms_derived.medication_data row, dates as "YYYY-MM-DD". */
export interface MedRow {
  sourceForm: string;
  medIdx: number;
  medId: number;
  medName: string;
  medClass: string;
  indication: string | null;
  indicationComment: string | null;
  dosage: number | null;
  use: number | null;
  frequencyPerMonth: number | null;
  compliance: number | null;
  start: string | null;
  end: string | null;
  stopped: boolean | null;
  durationDays: number | null;
  durationSource: string | null;
  /** Where the start came from: "first_dose", "onset", or "from_start" ("no meds" answers only, without a date). null = unknown. */
  startSource: string | null;
}

const isPast = (med: MedRow) => med.sourceForm.startsWith("past");

/** Identifies an entry within a subject. */
export const medKey = (med: MedRow) => `${med.sourceForm}:${med.medIdx}`;

/** The source form's variable with the entry's medication (as read by compute_medication.py). */
export const medNameVariable = (med: MedRow) => `chrpharm_med${med.medIdx}_name${isPast(med) ? "_past" : ""}`;

/** What it was taken for, in a few words: the comment, or the choice unless that is only "Other". */
export const shortIndication = ({ indication, indicationComment }: MedRow): string | null =>
  indicationComment?.trim() || (indication && indication !== "Other" ? indication : null);

/** What it was taken for, in full: the choice, and the comment in brackets. null = neither is filled in. */
export function indicationText({ indication, indicationComment }: MedRow): string | null {
  const choice = indication?.trim();
  const comment = indicationComment?.trim();
  return choice && comment ? `${choice} (${comment})` : choice || comment || null;
}

/* ------------------------------------------------------------------ missing fields */

const MISSING_NUMBERS = new Set([-9, -3, 99999, 999999]);

/** A number, or null when it is absent or a missing-data code. */
export function cleanNumber(v: number | null): number | null {
  return v === null || Number.isNaN(v) || MISSING_NUMBERS.has(v) ? null : v;
}

/** med_use code: PRN, other non-daily use, depot. */
const USE_INTERMITTENT = 2;
export const isIntermittent = (med: Pick<MedRow, "use">) => med.use === USE_INTERMITTENT;

/**
 * notAsked: REDCap only asks for compliance with daily use, and for the
 * frequency with intermittent use. An empty value is then not a data gap.
 */
export type FieldState = "known" | "missing" | "notAsked";

export interface FieldStates {
  dose: FieldState;
  compliance: FieldState;
  use: FieldState;
  frequency: FieldState;
}

export function fieldStates(med: MedRow): FieldStates {
  const state = (v: number | null, asked = true): FieldState =>
    cleanNumber(v) !== null ? "known" : asked ? "missing" : "notAsked";
  return {
    dose: state(med.dosage),
    compliance: state(med.compliance, med.use !== USE_INTERMITTENT),
    use: state(med.use),
    frequency: state(med.frequencyPerMonth, med.use === USE_INTERMITTENT),
  };
}

/** The fields that make up a dose. */
export type DoseFields = Pick<MedRow, "dosage" | "use" | "frequencyPerMonth">;

/** Average month length: med_frequency_per_month -> doses per day. */
const DAYS_PER_MONTH = 365.25 / 12;

/**
 * Average daily dose (mg of the drug), and the compliance (%) to apply to it for
 * the dose taken. null = unknown. Same rule as effective_daily_dose in
 * ampscz-formsdb/formsdb/helpers/medication.py.
 *
 * Daily use (or use missing): the dosage is the total daily dose.
 * Intermittent use: the dosage is the dose per intake, and the frequency the
 * number of doses taken per month. That is what was taken: compliance is 100.
 */
export function effectiveDailyDose(med: DoseFields & Pick<MedRow, "compliance">): {
  mg: number | null;
  compliance: number | null;
} {
  const dosage = cleanNumber(med.dosage);
  if (!isIntermittent(med)) return { mg: dosage, compliance: cleanNumber(med.compliance) };
  const frequency = cleanNumber(med.frequencyPerMonth);
  return { mg: dosage === null || frequency === null ? null : (dosage * frequency) / DAYS_PER_MONTH, compliance: 100 };
}

/** Classes with derived dose measures (EXPOSURE_CLASSES): a missing dose, frequency (intermittent use) or compliance (daily use) makes those NA. */
const DOSE_MEASURE_CLASSES = new Set(["ANTIPSYCHOTIC", "BENZODIAZEPINE", "ANTIDEPRESSANT"]);
export const affectsDoseMeasures = (med: MedRow) => DOSE_MEASURE_CLASSES.has(med.medClass);

/** What an entry can be incomplete in, in display order. */
export const GAPS = ["dose", "frequency", "compliance", "dates", "use"] as const;
export type Gap = (typeof GAPS)[number];

export function rowGaps(r: TimelineRow): Gap[] {
  const f = fieldStates(r.med);
  const missing: Record<Gap, boolean> = {
    dose: f.dose === "missing",
    frequency: f.frequency === "missing",
    compliance: f.compliance === "missing",
    dates: r.startUnknown || r.endUnknown,
    use: f.use === "missing",
  };
  return GAPS.filter((g) => missing[g]);
}

/** What is highlighted in the medication view. */
export interface Highlight {
  /** null = no restriction. */
  gap: Gap | null;
  /** ClassFamily keys. Empty = no restriction. */
  families: string[];
}

export const matchesHighlight = (r: TimelineRow, { gap, families }: Highlight) =>
  // A "no meds" answer has no class, and no dose that could be missing.
  isNoMeds(r)
    ? gap === null && families.length === 0
    : (gap === null || rowGaps(r).includes(gap)) && (families.length === 0 || families.includes(r.family.key));

/* ------------------------------------------------------------------ dates */

const DAY_MS = 86_400_000;

export function toUtcMs(date: string): number {
  return Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));
}

export function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

export interface CleanDate {
  date: string | null;
  /** Original value when it was dropped as a placeholder / missing-data code. */
  raw?: string;
  reason?: string;
}

/**
 * REDCap/RPMS encode missing dates as placeholder years: 1903 (= −3),
 * 1909 (= −9), 1901 (ongoing placeholder) and 1900. Any year before 1910 is
 * treated as missing.
 */
export function cleanMedDate(value: string | null | undefined): CleanDate {
  if (!value) return { date: null };
  const date = value.slice(0, 10);
  const year = Number(date.slice(0, 4));
  if (year >= 1910) return { date };
  const reason =
    year === 1903
      ? "missing-data code (−3)"
      : year === 1909
        ? "missing-data code (−9)"
        : year === 1901
          ? "placeholder date (1901)"
          : "placeholder date";
  return { date: null, raw: date, reason };
}

/**
 * Study day, DPdash convention (dpdash.get_days_between_dates):
 * consent = day 1, after = diff + 1, before = −(|diff| + 1). There is no day 0.
 */
export function studyDay(date: string, consent: string): number {
  const diff = Math.round((toUtcMs(date) - toUtcMs(consent)) / DAY_MS);
  return diff >= 0 ? diff + 1 : -(Math.abs(diff) + 1);
}

export function formatStudyDay(day: number): string {
  return day > 0 ? `day ${day}` : `day −${Math.abs(day)}`;
}

/** "2024-05-21 – 2024-05-24", or one date for a single day. */
export const formatPeriod = ({ start, end }: Window) => (start === end ? start : `${start} – ${end}`);

/** A date typed as YYYY-MM-DD. null = not complete, or not in the calendar (2025-02-31). */
export function parseDate(text: string): string | null {
  const date = text.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const ms = toUtcMs(date);
  return !Number.isNaN(ms) && fromUtcMs(ms) === date ? date : null;
}

/** Whole days from one date to a later one. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Days in a range, both ends included: a single day is 1, as in the days taken. */
export const spanDays = ({ start, end }: Window) => daysBetween(start, end) + 1;

/** "1 day", "4,240 days" */
export const formatDays = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "day" : "days"}`;

/** "today", "12 days ago", "5 months ago", "2.3 years ago" */
export function ageText(days: number): string {
  if (days <= 0) return "today";
  if (days < 60) return `${days} ${days === 1 ? "day" : "days"} ago`;
  if (days < 730) return `${Math.round(days / 30.44)} months ago`;
  return `${(days / 365.25).toFixed(1)} years ago`;
}

/* ------------------------------------------------------------------ last update */

export interface FormUpdate {
  sourceForm: string;
  /** Date of last data entry. null = missing or unusable. */
  date: string | null;
}

export interface LastUpdates {
  /** Latest update of the current-medication forms: ongoing medications are known up to it. */
  current: string | null;
  past: string | null;
  forms: FormUpdate[];
}

/** The RPMS import writes this when a form has no usable contact date (PHARM_NO_CONTACT_DATE). */
const NO_CONTACT_DATE = "2030-01-01";

export function lastUpdates(raw: FormUpdate[], today: string): LastUpdates {
  const forms = raw
    .map(({ sourceForm, date }) => {
      const d = cleanMedDate(date).date;
      return { sourceForm, date: d === NO_CONTACT_DATE || (d && d > today) ? null : d };
    })
    .sort((a, b) => a.sourceForm.localeCompare(b.sourceForm));
  const latest = (past: boolean) =>
    forms.reduce<string | null>(
      (max, f) => (f.sourceForm.startsWith("past") === past && f.date && (!max || f.date > max) ? f.date : max),
      null,
    );
  return { current: latest(false), past: latest(true), forms };
}

/** Visit dates are estimates and data entry can lag, so a visit only counts after this many days. */
const VISIT_GRACE_DAYS = 30;

/** Number of visits that took place well after the update. */
export function visitsSince(visits: string[], updated: string, today: string): number {
  return visits.filter((v) => v <= today && daysBetween(updated, v) > VISIT_GRACE_DAYS).length;
}

/* ------------------------------------------------------------------ visits */

export interface VisitGroup {
  date: string;
  /** Events on that date, in the order given. */
  events: string[];
}

/** Visits by date. Several visits on one date are common. */
export function groupVisitsByDate(visits: { event: string; date: string }[]): VisitGroup[] {
  const byDate = new Map<string, string[]>();
  for (const v of visits) byDate.set(v.date, [...(byDate.get(v.date) ?? []), v.event]);
  return [...byDate].map(([date, events]) => ({ date, events })).sort((a, b) => a.date.localeCompare(b.date));
}

/** "at M12", "between M12 and M18", "before Scr" or "after M24". null without visits. */
export function visitContext(groups: VisitGroup[], date: string, label: (g: VisitGroup) => string): string | null {
  if (groups.length === 0) return null;
  const next = groups.findIndex((g) => g.date >= date);
  if (next === -1) return `after ${label(groups[groups.length - 1])}`;
  if (groups[next].date === date) return `at ${label(groups[next])}`;
  return next === 0 ? `before ${label(groups[0])}` : `between ${label(groups[next - 1])} and ${label(groups[next])}`;
}

/* ------------------------------------------------------------------ classes */

export interface ClassFamily {
  key: string;
  label: string;
  /** CSS color (validated palette slot). */
  color: string;
}

const FAMILIES: Record<string, ClassFamily> = {
  antipsychotic: { key: "antipsychotic", label: "Antipsychotic", color: "var(--viz-1)" },
  antidepressant: { key: "antidepressant", label: "Antidepressant", color: "var(--viz-2)" },
  moodStabilizer: { key: "moodStabilizer", label: "Mood stabilizer", color: "var(--viz-3)" },
  benzodiazepine: { key: "benzodiazepine", label: "Benzodiazepine", color: "var(--viz-4)" },
  /** Gabapentin, buspirone…: related, but not part of the benzodiazepine exposure. */
  nonbenzoAnxiolytic: { key: "nonbenzoAnxiolytic", label: "Non-benzo anxiolytic", color: "var(--viz-4b)" },
  stimulant: { key: "stimulant", label: "Stimulant", color: "var(--viz-5)" },
  miscPsychotropic: { key: "miscPsychotropic", label: "Misc. psychotropic", color: "var(--viz-6)" },
  supplement: { key: "supplement", label: "Vitamin / supplement", color: "var(--viz-7)" },
  other: { key: "other", label: "Other (somatic)", color: "var(--viz-other)" },
  /** Special codes 111 / 777 / 888. Drawn hatched, which sets it apart from "other". */
  unknown: { key: "unknown", label: "Unknown / not coded medication", color: "var(--viz-other)" },
};

/** Fixed legend order (slot order). */
export const FAMILY_ORDER = Object.values(FAMILIES);

const CLASS_TO_FAMILY: Record<string, string> = {
  ANTIPSYCHOTIC: "antipsychotic",
  ANTIDEPRESSANT: "antidepressant",
  "MOOD STABILIZER": "moodStabilizer",
  BENZODIAZEPINE: "benzodiazepine",
  "NONBENZO ANXIOLYTIC": "nonbenzoAnxiolytic",
  STIMULANT: "stimulant",
  "MISC. PSYCHOTROPIC": "miscPsychotropic",
  "VITAMIN/SUPPLEMENT": "supplement",
  "SPECIAL CODE": "unknown",
};

export function classFamily(medClass: string | null | undefined): ClassFamily {
  return FAMILIES[CLASS_TO_FAMILY[(medClass ?? "").toUpperCase()] ?? "other"];
}

/* ------------------------------------------------------------------ rows */

export type RowKind = "range" | "ongoing" | "openStart" | "openEnd" | "undated";

export interface TimelineRow {
  key: string;
  med: MedRow;
  group: "current" | "past";
  family: ClassFamily;
  start: CleanDate;
  end: CleanDate;
  kind: RowKind;
  ongoing: boolean;
  /** "No meds" from the start: no start date, but known to cover every earlier day. */
  fromStart: boolean;
  startUnknown: boolean;
  endUnknown: boolean;
  flags: string[];
  startDay: number | null;
  endDay: number | null;
}

export interface SubjectMedications {
  rows: TimelineRow[];
  /** "No meds" answers (code 999), with the period they are about. */
  noMeds: TimelineRow[];
}

/**
 * Split a subject's medication rows into timeline rows and "no meds" answers.
 * Special codes (medication unknown or not coded) are timeline rows too.
 * `today` is passed in so this stays pure.
 */
export function toTimelineRows(meds: MedRow[], consent: string | null, today: string): SubjectMedications {
  const all = meds.map((med) => toRow(med, consent, today));
  return {
    rows: all.filter((r) => !isNoMeds(r)).sort(compareByTimeline),
    noMeds: all.filter(isNoMeds).sort(compareByStart),
  };
}

/** Entries of the current forms, then past ones, each by start date. */
export const compareByTimeline = (a: TimelineRow, b: TimelineRow) =>
  (a.group === b.group ? 0 : a.group === "current" ? -1 : 1) || compareByStart(a, b);

function toRow(med: MedRow, consent: string | null, today: string): TimelineRow {
  const start = cleanMedDate(med.start);
  const end = cleanMedDate(med.end);
  const s = start.date;
  const e = end.date;
  const ongoing = med.stopped === false;
  const fromStart = !s && med.startSource === "from_start";

  const flags: string[] = [];
  if (s && e && e < s) flags.push("End date is before start date");
  if (e && e > today) flags.push("End date is in the future");

  let kind: RowKind;
  if (!s && !e) kind = "undated";
  else if (ongoing && e) kind = "ongoing";
  else if (!s) kind = "openStart";
  else if (!e) kind = "openEnd";
  else kind = "range";

  return {
    key: medKey(med),
    med,
    group: isPast(med) ? "past" : "current",
    family: classFamily(med.medClass),
    start,
    end,
    kind,
    ongoing,
    fromStart,
    startUnknown: !s && !fromStart,
    endUnknown: !e,
    flags,
    startDay: s && consent ? studyDay(s, consent) : null,
    endDay: e && consent ? studyDay(e, consent) : null,
  };
}

/** By start date ("from the start" first; the end date when unknown), then by name. */
export function compareByStart(a: TimelineRow, b: TimelineRow): number {
  const date = (r: TimelineRow) => (r.fromStart ? `0 ${r.end.date ?? "9999"}` : (r.start.date ?? r.end.date ?? "9999"));
  return date(a).localeCompare(date(b)) || a.med.medName.localeCompare(b.med.medName);
}

/* ------------------------------------------------------------------ no meds */

export const isNoMeds = (r: TimelineRow) => r.med.medClass === "NO_MEDS";

/** A "no meds" answer: several forms, or several entries of one, can give the same. */
export interface NoMedsPeriod {
  key: string;
  /** Entries with this period, at least one. */
  rows: TimelineRow[];
}

/** One per period, in start order. Equal answers without any date are one "period" too. */
export function noMedsPeriods(noMeds: TimelineRow[]): NoMedsPeriod[] {
  const periods = new Map<string, NoMedsPeriod>();
  for (const r of noMeds) {
    const key = `${r.kind} ${r.fromStart ? "from start" : r.start.date} ${r.end.date}`;
    const period = periods.get(key);
    if (period) period.rows.push(r);
    else periods.set(key, { key, rows: [r] });
  }
  return [...periods.values()];
}

/** "from the start until 2023-01-31", "2023-01-31 – 2024-02-01", "since 2024-02-01, as of 2024-08-01" */
export function periodText({ kind, fromStart, start: { date: s }, end: { date: e } }: TimelineRow): string {
  if (fromStart) {
    if (!e) return "from the start, end unknown";
    return kind === "ongoing" ? `from the start, as of ${e}` : `from the start until ${e}`;
  }
  switch (kind) {
    case "undated":
      return "undated";
    case "ongoing":
      return s ? `since ${s}, as of ${e}` : `as of ${e}`;
    case "openStart":
      return `until ${e}`;
    case "openEnd":
      return `from ${s}, end unknown`;
    case "range":
      return s === e ? `on ${s}` : `${s} – ${e}`;
  }
}

/** Days on which an entry is known to apply: only one when its start or end is unknown. null = none, or contradictory dates. */
function knownPeriod(r: TimelineRow): Window | null {
  const start = r.fromStart ? "0000-01-01" : (r.start.date ?? r.end.date);
  const end = r.end.date ?? r.start.date;
  return start && end && start <= end ? { start, end } : null;
}

/** Medications known to be taken on a day of the period: they contradict its "no meds" answer. */
export function takenDuring(period: TimelineRow, rows: TimelineRow[]): TimelineRow[] {
  const p = knownPeriod(period);
  return rows.filter((r) => {
    const taken = knownPeriod(r);
    return p && taken && taken.start <= p.end && taken.end >= p.start;
  });
}

/* ------------------------------------------------------------------ axis */

export interface Window {
  start: string;
  end: string;
}

/** Days shown before consent in the study window. */
const LEAD_IN_DAYS = 14;

/**
 * Visible time range. Default ("study window"): exactly LEAD_IN_DAYS before
 * consent, so every subject starts at the same study day, through the last
 * visit / latest end. Full history (and subjects without a consent date):
 * everything placed on the timeline, and at least the study window, so that a
 * date in one is always in the other.
 */
export function timeWindow(rows: TimelineRow[], consent: string | null, visits: string[], full: boolean): Window {
  const placed = rows.filter((r) => r.kind !== "undated");
  const all = [...placed.flatMap((r) => [r.start.date, r.end.date]), ...visits, ...(consent ? [consent] : [])].filter(
    (d): d is string => !!d,
  );
  if (all.length === 0) {
    const anchor = consent ?? "2020-01-01";
    return { start: addDays(anchor, -365), end: addDays(anchor, 365) };
  }
  const min = (xs: string[]) => xs.reduce((a, b) => (b < a ? b : a));
  const max = (xs: string[]) => xs.reduce((a, b) => (b > a ? b : a));

  // 2% padding so markers at the edges stay visible.
  const pad = (start: string, end: string) => Math.max(7, Math.round((toUtcMs(end) - toUtcMs(start)) / DAY_MS / 50));

  if (full || !consent) {
    const start = min(all);
    const end = max(all);
    const padded = { start: addDays(start, -pad(start, end)), end: addDays(end, pad(start, end)) };
    if (!consent) return padded;
    const study = timeWindow(rows, consent, visits, false);
    return { start: min([padded.start, study.start]), end: max([padded.end, study.end]) };
  }
  // No padding at the start: it grows with the span, so the lead-in would differ between subjects.
  const start = addDays(consent, -LEAD_IN_DAYS);
  const end = max([addDays(consent, 30), ...visits, ...placed.map((r) => r.end.date).filter((d): d is string => !!d)]);
  return { start, end: addDays(end, pad(start, end)) };
}

/** Position of a date in the window, in percent (unclamped). */
export function positionPct(date: string, w: Window): number {
  const lo = toUtcMs(w.start);
  const hi = toUtcMs(w.end);
  return ((toUtcMs(date) - lo) / (hi - lo)) * 100;
}

/** Date at a position in the window (inverse of positionPct), clamped to the window. */
export function dateAtPct(pct: number, w: Window): string {
  const days = (toUtcMs(w.end) - toUtcMs(w.start)) / DAY_MS;
  return addDays(w.start, Math.round((Math.min(100, Math.max(0, pct)) / 100) * days));
}

export function clampDate(date: string, w: Window): string {
  return date < w.start ? w.start : date > w.end ? w.end : date;
}

/**
 * First day that the cumulative measures count, up to `date`: the start of the selected range, or
 * the first known start of a record. null: no record has one.
 */
export function countedFrom(rows: TimelineRow[], from: string | null, date: string): string | null {
  if (from) return from;
  const first = rows.flatMap((r) => r.start.date ?? []).sort()[0];
  return first && first > date ? date : (first ?? null);
}

/** On which side of the window a date lies. null = in it. */
export function outsideWindow(date: string, w: Window): "before" | "after" | null {
  return date < w.start ? "before" : date > w.end ? "after" : null;
}

/** Shortest range that can be shown, in days. A full window is never shorter: see `pad` in timeWindow. */
export const MIN_VIEW_DAYS = 14;

/** Fits a range into the bounds, at least MIN_VIEW_DAYS long. */
export function clampRange(range: Window, bounds: Window): Window {
  const start = clampDate(range.start, { start: bounds.start, end: addDays(bounds.end, -MIN_VIEW_DAYS) });
  return { start, end: clampDate(range.end, { start: addDays(start, MIN_VIEW_DAYS), end: bounds.end }) };
}

/** Moves one end of the range to a date, or as close as the bounds and the other end allow. */
export function resizeRange(range: Window, edge: "start" | "end", date: string, bounds: Window): Window {
  return edge === "start"
    ? { ...range, start: clampDate(date, { start: bounds.start, end: addDays(range.end, -MIN_VIEW_DAYS) }) }
    : { ...range, end: clampDate(date, { start: addDays(range.start, MIN_VIEW_DAYS), end: bounds.end }) };
}

/** Shifts the range, up to the bounds. Its length stays the same. */
export function moveRange(range: Window, days: number, bounds: Window): Window {
  const shift = Math.min(daysBetween(range.end, bounds.end), Math.max(daysBetween(range.start, bounds.start), days));
  return { start: addDays(range.start, shift), end: addDays(range.end, shift) };
}

/** A label on the axis that belongs to a position. All in % of the track. */
export interface Chip {
  pct: number;
  /** Which part of the chip is at the position: 0 = its left edge, 1 = its right edge. */
  align: number;
  /** What it covers. */
  span: [number, number];
}

const chipAt = (pct: number, width: number, align: number): Chip => ({
  pct,
  align,
  span: [pct - align * width, pct + (1 - align) * width],
});

/** A chip slides from left- to right-aligned with its position, so it touches its line and never leaves the track. */
export const placeChip = ({ pct, width }: { pct: number; width: number }) => chipAt(pct, width, pct / 100);

/**
 * Chips for the start (if any) and the end of a range. When they are too close
 * to slide freely, the start's is left of its line and the end's right of it: they
 * then never overlap, and still touch their lines. At the edges of the track
 * they are pushed inwards.
 */
export function placeChips(
  start: { pct: number; width: number } | null,
  end: { pct: number; width: number },
): { start: Chip | null; end: Chip } {
  const free = { start: start && placeChip(start), end: placeChip(end) };
  if (!start || !free.start || free.start.span[1] <= free.end.span[0]) return free;
  if (start.pct < start.width)
    return { start: chipAt(0, start.width, 0), end: chipAt(Math.max(end.pct, start.width), end.width, 0) };
  if (end.pct + end.width > 100)
    return { start: chipAt(Math.min(start.pct, 100 - end.width), start.width, 1), end: chipAt(100, end.width, 1) };
  return { start: chipAt(start.pct, start.width, 1), end: chipAt(end.pct, end.width, 0) };
}

export interface Tick {
  date: string;
  label: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Longest span with several ticks per month, in days. */
const WEEKLY_TICKS_MAX = 75;
/** About a week apart, and the same in every month: the ticks don't shift while the window is moved. */
const TICK_DAYS = [1, 8, 15, 22];

/** Months between ticks, each with the longest span it is the first choice for, in days (0 = never). All start in January. */
const TICK_MONTHS: [months: number, maxDays: number][] = [
  [1, 365 * 1.5],
  [3, 365 * 4],
  [6, 0],
  [12, 365 * 8],
  [24, 365 * 16],
  [60, 365 * 40],
  [120, Infinity],
];
/** Width of a label and the gap to the next: "Oct ’24", and "2024". */
const TICK_LABEL_PX = 52;
const YEAR_LABEL_PX = 40;
/** The gap in these widths, and the margin beside a track. */
const LABEL_GAP_PX = 8;
const TRACK_MARGIN_PX = 8;

/**
 * Calendar ticks aligned to month starts. The step grows with the span, and
 * further while the labels don't fit in `px`, the width of the track. A tick too
 * close to an edge for its label is left out.
 */
export function timeTicks(w: Window, px = Infinity): Tick[] {
  const spanDays = (toUtcMs(w.end) - toUtcMs(w.start)) / DAY_MS;
  const fits = (stepDays: number, labelPx: number) => (stepDays / spanDays) * px >= labelPx;
  const weekly = spanDays <= WEEKLY_TICKS_MAX && fits(7, TICK_LABEL_PX);
  const smallest = TICK_MONTHS.findIndex(([, maxDays]) => spanDays <= maxDays);
  const [stepMonths] =
    TICK_MONTHS.slice(smallest).find(([months]) => fits(months * 30, months >= 12 ? YEAR_LABEL_PX : TICK_LABEL_PX)) ??
    TICK_MONTHS[TICK_MONTHS.length - 1];
  const labelPx = !weekly && stepMonths >= 12 ? YEAR_LABEL_PX : TICK_LABEL_PX;
  const margin = (Math.max(0, (labelPx - LABEL_GAP_PX) / 2 - TRACK_MARGIN_PX) / px) * 100;
  const add = (date: string, label: string) => {
    const pct = positionPct(date, w);
    if (pct >= margin && pct <= 100 - margin) ticks.push({ date, label });
  };
  let y = Number(w.start.slice(0, 4));
  let m = Number(w.start.slice(5, 7)) - 1;
  // Advance to the first month boundary inside the window that is a multiple of the step.
  const total = () => y * 12 + m;
  const aligned = (t: number) => t % stepMonths === 0;
  const ticks: Tick[] = [];
  for (let guard = 0; guard < 2000; guard++) {
    const date = `${y}-${String(m + 1).padStart(2, "0")}-01`;
    if (date > w.end) break;
    if (weekly) {
      for (const day of TICK_DAYS) {
        add(addDays(date, day - 1), `${MONTHS[m]} ${day}`);
      }
    } else if (aligned(total())) {
      add(date, stepMonths >= 12 ? String(y) : `${MONTHS[m]} ’${String(y).slice(2)}`);
    }
    m++;
    if (m === 12) {
      m = 0;
      y++;
    }
  }
  return ticks;
}

/* ------------------------------------------------------------------ table sort */

export type MedSortKey = "name" | "class" | "indication" | "dose" | "compliance" | "start" | "end" | "duration" | "status";
export type SortDir = "asc" | "desc";

export function medStatus(r: TimelineRow): string {
  if (r.kind === "undated") return "undated";
  if (r.ongoing) return "ongoing";
  if (r.med.stopped) return "stopped";
  if (r.kind === "openEnd") return "end unknown";
  return "—";
}

function sortValue(r: TimelineRow, key: MedSortKey): string | number | null {
  switch (key) {
    case "name":
      return r.med.medName || null;
    case "class":
      return r.med.medClass || null;
    case "indication":
      return indicationText(r.med);
    case "status": {
      const s = medStatus(r);
      return s === "—" ? null : s;
    }
    case "dose":
      return cleanNumber(r.med.dosage);
    case "compliance":
      return cleanNumber(r.med.compliance);
    case "start":
      return r.fromStart ? "0000-01-01" : r.start.date;
    case "end":
      return r.end.date;
    case "duration":
      return r.med.durationDays;
  }
}

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/**
 * Sort table rows by a column. Missing values always go last (in both
 * directions); ties keep the incoming order (Array.prototype.sort is stable).
 * Returns a new array.
 */
export function sortMedRows(rows: TimelineRow[], key: MedSortKey, dir: SortDir): TimelineRow[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = sortValue(a, key);
    const vb = sortValue(b, key);
    if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
    const c = typeof va === "number" && typeof vb === "number" ? va - vb : collator.compare(String(va), String(vb));
    return sign * c;
  });
}
