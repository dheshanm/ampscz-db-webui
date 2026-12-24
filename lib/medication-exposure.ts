/**
 * Derived medication measures at any date (pure; no DB, no clock reads).
 *
 * Port of ampscz-formsdb: formsdb/runners/compute/compute_medication_derived.py
 * and formsdb/helpers/medication.py. The definitions and decisions are in
 * compute_medication_derived.md. `pnpm test:parity` checks this port against
 * forms_derived.medication_derived.
 *
 * Differences from the pipeline:
 *   - `undatedFrom` and `from` (see ExposureOptions). null = exact pipeline rule.
 *   - every NA carries the records that caused it, and `documented` gives the
 *     part of an exposure that rests on known days only.
 *   - the antidepressant doses (`ad`) are computed here only, so the parity test
 *     can't check them.
 */
import {
  AD_EQUIVALENT_DOSE,
  AP_EQUIVALENT_DOSE,
  AP_LEUCHT_FACTOR,
  BZD_EQUIVALENT_DOSE,
  drugNameKey,
} from "./medication-equivalents";
import { cleanMedDate, cleanNumber, effectiveDailyDose, fromUtcMs, type MedRow, toUtcMs, type Window } from "./medications";

const DAY_MS = 86_400_000;
const DAYS_PER_YEAR = 365.25;
/** 777: MEDICATION BUT NAME UNKNOWN, 888: NO INFORMATION */
const INCONCLUSIVE_MED_IDS = new Set([777, 888]);
/** A record that leaves the medications unknown: it makes the measures of every class NA. */
export const isInconclusive = (med: MedRow) => INCONCLUSIVE_MED_IDS.has(med.medId);
const PAST_FORM = "past_pharmaceutical_treatment";

/** Output prefix -> med_class, in pipeline column order. */
export const CLASS_PREFIXES = {
  ap: "ANTIPSYCHOTIC",
  ad: "ANTIDEPRESSANT",
  bzd: "BENZODIAZEPINE",
  ms: "MOOD STABILIZER",
  stim: "STIMULANT",
} as const;
export type ClassPrefix = keyof typeof CLASS_PREFIXES;
export const CLASS_KEYS = Object.keys(CLASS_PREFIXES) as ClassPrefix[];

/**
 * Classes with cumulative mg and days measures, in the order they are shown. The panel and the
 * strips of the timeline are both built from this list; `affectsDoseMeasures` must agree with it.
 */
export const EXPOSURE_CLASSES = [
  { key: "ap", medClass: CLASS_PREFIXES.ap, label: "Antipsychotic", reference: "haloperidol", inPipeline: true },
  { key: "bzd", medClass: CLASS_PREFIXES.bzd, label: "Benzodiazepine", reference: "diazepam", inPipeline: true },
  /** Not in medication_derived: see `ExposureMeasures.ad`. */
  { key: "ad", medClass: CLASS_PREFIXES.ad, label: "Antidepressant", reference: "fluoxetine", inPipeline: false },
] as const;
export type ExposureClass = (typeof EXPOSURE_CLASSES)[number]["key"];
/** Antipsychotic equivalence table (benzodiazepines and antidepressants only have one). */
export type DoseTable = "standard" | "leucht";

const dayNumber = (date: string) => toUtcMs(date) / DAY_MS;
const dayToDate = (day: number) => fromUtcMs(day * DAY_MS);

/* ------------------------------------------------------------------ types */

export type Cause =
  | "ongoingPastContact"
  | "endUnknown"
  | "endBeforeStart"
  | "startUnknown"
  | "undatedEarlier"
  | "undatedNoDuration"
  | "undatedBeforeRange"
  | "inconclusive"
  | "missingDose"
  | "missingFrequency"
  | "noEquivalent"
  | "missingCompliance"
  | "neverPrescribed"
  | "ageUnknown";

/** Why a measure is NA, and which record is responsible (null: not a record). */
export interface Reason {
  cause: Cause;
  med: MedRow | null;
}

export interface Measure<T = number> {
  /** null = NA; `reasons` then says why. */
  value: T | null;
  reasons: Reason[];
}

export interface ExposureOptions {
  /**
   * Undated past records (no start, no end) count as taken from this date on,
   * and are unknown before it. null = count at every date (pipeline rule, which
   * only ever evaluates the screening and baseline visits).
   */
  undatedFrom: string | null;
  /**
   * First day that counts for the cumulative doses and the days taken. They then
   * cover the range from it to the date. null = from the first record on
   * (pipeline rule). Every other measure is about the date itself.
   */
  from?: string | null;
}

/** A medication row with cleaned dates as day numbers. */
interface Rec {
  med: MedRow;
  start: number | null;
  end: number | null;
}

/** Cleaned input, reusable across dates. */
export interface PreparedMeds {
  byClass: Record<ClassPrefix, Rec[]>;
  inconclusive: Rec[];
}

export interface RecordState {
  /** Started on or before the date. null = unknown. */
  started: boolean | null;
  /** Being taken on the date. null = unknown. */
  active: boolean | null;
  /** Days taken up to and including the date. null = unknown. */
  days: number | null;
  /** Dated days taken up to the date (day numbers, inclusive), if known. */
  interval: [number, number] | null;
  /** Set when any of the above is unknown. */
  cause: Cause | null;
}

export type History = "never" | "past" | "ongoing";

export interface DoseMeasures {
  cumulativePrescribed: Measure;
  cumulativeTaken: Measure;
  prescribedOnDay: Measure;
  takenOnDay: Measure;
}

/**
 * The part of an exposure that is known: days with a known state only, and for
 * the mg values a known dose (and frequency or compliance). mg = null: no record contributes
 * a known dose, which is not the same as a known 0.
 */
export interface DocumentedPart {
  days: number;
  prescribed: number | null;
  taken: number | null;
  prescribedOnDay: number | null;
  takenOnDay: number | null;
  /** A record of the class is known to have started. */
  used: boolean;
}

/**
 * What one record adds to a dose measure. The contributions add up to the
 * measure, or to its documented part when it is NA.
 */
export interface Contribution {
  med: MedRow;
  /**
   * When the record supplies the dose, in date order. Not its recorded dates: a
   * later record of the same drug takes over while it runs, and one that is
   * fully replaced has no period. null = undated, only the duration is known.
   */
  periods: Window[] | null;
  /** Days in those periods. */
  days: number;
  /** Average mg of the drug per day. */
  mgPerDay: number | null;
  /** mg of the drug -> equivalent mg. */
  factor: number | null;
  /** Percent. Always 100 for intermittent use, see effectiveDailyDose. */
  compliance: number | null;
  /** Equivalent mg over the days supplied. null = unknown, see the causes. */
  prescribed: number | null;
  taken: number | null;
  prescribedCause: Cause | null;
  takenCause: Cause | null;
}

export interface ClassExposure extends DoseMeasures {
  days: Measure;
  history: Measure<History>;
  documented: DocumentedPart;
  contributions: { cumulative: Contribution[]; onDay: Contribution[] };
}

/** A record known to have started. */
export interface Use {
  med: MedRow;
  state: RecordState;
}

export interface AgeReference {
  ageMonths: number;
  date: string;
}

export interface ExposureMeasures {
  /** A 777 / 888 record covers the date. */
  inconclusive: boolean;
  current: Record<ClassPrefix, Measure<0 | 1>>;
  /** Records started on or before the date, in start order (unknown starts first). */
  uses: Record<ClassPrefix, Use[]>;
  ap: Record<DoseTable, ClassExposure>;
  bzd: ClassExposure;
  /**
   * Fluoxetine-equivalent exposure (Hayasaka 2015).
   *
   * Computed here only — `forms_derived.medication_derived` has no antidepressant dose columns, so
   * this measure is absent from the parity test and no pipeline rerun is needed to show it.
   * NA with a drug that Hayasaka doesn't cover, e.g. duloxetine: see `pending` and `excluded` in
   * `equivalents/antidepressant-fluoxetine-hayasaka.json`.
   */
  ad: ClassExposure;
  everPsychotropic: Measure<0 | 1>;
  /** Years. */
  ageFirstPsychotropic: Measure;
}

/* ------------------------------------------------------------------ input */

export function prepareMeds(meds: MedRow[]): PreparedMeds {
  const recs = meds.map((med): Rec => {
    const start = cleanMedDate(med.start).date;
    const end = cleanMedDate(med.end).date;
    return { med, start: start ? dayNumber(start) : null, end: end ? dayNumber(end) : null };
  });
  // Ordered by start date, so later-started records come after (and supersede) earlier ones.
  recs.sort((a, b) => (a.start ?? -Infinity) - (b.start ?? -Infinity) || a.med.medIdx - b.med.medIdx);
  const ofClass = (k: ClassPrefix) => recs.filter((r) => r.med.medClass === CLASS_PREFIXES[k]);
  return {
    byClass: { ap: ofClass("ap"), ad: ofClass("ad"), bzd: ofClass("bzd"), ms: ofClass("ms"), stim: ofClass("stim") },
    inconclusive: recs.filter((r) => isInconclusive(r.med)),
  };
}

/* ------------------------------------------------------------------ record state */

function stateOn(r: Rec, day: number, undatedFrom: number | null): RecordState {
  const { start, end } = r;
  const ongoing = r.med.stopped === false;
  const state = (s: Partial<RecordState>): RecordState => ({
    started: null,
    active: null,
    days: null,
    interval: null,
    cause: null,
    ...s,
  });

  if (start !== null) {
    if (start > day) return state({ started: false, active: false });
    if (end === null) return state({ started: true, cause: "endUnknown" });
    if (end < start) return state({ started: true, cause: "endBeforeStart" });
    if (day <= end) return state({ started: true, active: true, interval: [start, day], days: day - start + 1 });
    if (ongoing) return state({ started: true, cause: "ongoingPastContact" });
    return state({ started: true, active: false, interval: [start, end], days: end - start + 1 });
  }

  if (r.med.sourceForm === PAST_FORM && end === null) {
    if (undatedFrom !== null && day < undatedFrom) return state({ cause: "undatedEarlier" });
    const duration = cleanNumber(r.med.durationDays);
    const known = duration !== null && duration >= 0;
    return state({
      started: true,
      active: false,
      days: known ? Math.round(duration) : null,
      cause: known ? null : "undatedNoDuration",
    });
  }

  if (end !== null && end < day) return state({ started: true, active: ongoing ? null : false, cause: "startUnknown" });
  return state({ cause: "startUnknown" });
}

/** State of one medication record on a date. */
export function recordState(med: MedRow, date: string, opts: ExposureOptions): RecordState {
  const start = cleanMedDate(med.start).date;
  const end = cleanMedDate(med.end).date;
  return stateOn(
    { med, start: start ? dayNumber(start) : null, end: end ? dayNumber(end) : null },
    dayNumber(date),
    opts.undatedFrom ? dayNumber(opts.undatedFrom) : null,
  );
}

/* ------------------------------------------------------------------ doses */

/**
 * mg of the drug -> equivalent mg: haloperidol for AP, diazepam for BZD, fluoxetine for AD.
 * null = not in the table, which the caller turns into a `noEquivalent` NA.
 */
export function doseFactor(med: MedRow, cls: ExposureClass, table: DoseTable): number | null {
  if (cls === "bzd" || cls === "ad") {
    const [doses, reference] = cls === "bzd" ? [BZD_EQUIVALENT_DOSE, 5] : [AD_EQUIVALENT_DOSE, 40];
    const name = drugNameKey(med.medName);
    const eq = Object.hasOwn(doses, name) ? doses[name] : null;
    return eq === null ? null : reference / eq;
  }
  if (table === "leucht") return AP_LEUCHT_FACTOR[med.medId] ?? null;
  const eq = AP_EQUIVALENT_DOSE[med.medId];
  return eq === undefined ? null : 50 / eq;
}

interface DailyDose {
  prescribed: number | null;
  taken: number | null;
  prescribedCause: Cause | null;
  takenCause: Cause | null;
}

/** Equivalent mg per day. For intermittent / PRN use this is an average: see effectiveDailyDose. */
function dailyDose(med: MedRow, cls: ExposureClass, table: DoseTable): DailyDose {
  const { mg, compliance } = effectiveDailyDose(med);
  const factor = doseFactor(med, cls, table);
  if (mg === null || factor === null) {
    const cause: Cause = cleanNumber(med.dosage) === null ? "missingDose" : mg === null ? "missingFrequency" : "noEquivalent";
    return { prescribed: null, taken: null, prescribedCause: cause, takenCause: cause };
  }
  const prescribed = mg * factor;
  return {
    prescribed,
    taken: compliance === null ? null : prescribed * (compliance / 100),
    prescribedCause: null,
    takenCause: compliance === null ? "missingCompliance" : null,
  };
}

/* ------------------------------------------------------------------ intervals */

interface DatedRec {
  rec: Rec;
  interval: [number, number];
}

/** Days covered by at least one interval (inclusive ends). */
function unionDays(intervals: [number, number][]): number {
  let total = 0;
  let covered = -Infinity;
  for (const [s, e] of [...intervals].sort((a, b) => a[0] - b[0])) {
    const from = Math.max(s, covered + 1);
    if (e >= from) {
      total += e - from + 1;
      covered = e;
    }
  }
  return total;
}

/**
 * When each record supplies the dose of its drug (med_id). Records of one drug
 * supersede each other: where they overlap, the latest-started one counts.
 * `dated` must be in start order. Records that supply no day are left out.
 */
function suppliedPeriods(dated: DatedRec[]): Map<Rec, [number, number][]> {
  const out = new Map<Rec, [number, number][]>();
  for (const medId of new Set(dated.map((d) => d.rec.med.medId))) {
    const recs = dated.filter((d) => d.rec.med.medId === medId);
    const edges = [...new Set(recs.flatMap(({ interval: [s, e] }) => [s, e + 1]))].sort((a, b) => a - b);
    for (let i = 0; i + 1 < edges.length; i++) {
      const supplier = recs.findLast(({ interval: [s, e] }) => s <= edges[i] && edges[i] <= e);
      if (!supplier) continue;
      const periods = out.get(supplier.rec) ?? [];
      out.set(supplier.rec, periods);
      const last = periods.at(-1);
      if (last && last[1] + 1 === edges[i]) last[1] = edges[i + 1] - 1;
      else periods.push([edges[i], edges[i + 1] - 1]);
    }
  }
  return out;
}

const periodDays = (periods: [number, number][]) => periods.reduce((sum, [s, e]) => sum + e - s + 1, 0);
const suppliedDays = (dated: DatedRec[]) =>
  [...suppliedPeriods(dated)].map(([rec, periods]): [Rec, number] => [rec, periodDays(periods)]);

/* ------------------------------------------------------------------ measures */

interface StatedRec {
  rec: Rec;
  state: RecordState;
}

const known = <T>(value: T): Measure<T> => ({ value, reasons: [] });
const na = <T>(reasons: Reason[]): Measure<T> => ({ value: null, reasons });
const because = ({ rec, state }: StatedRec): Reason => ({ cause: state.cause ?? "startUnknown", med: rec.med });
const inconclusiveReasons = (recs: Rec[]): Reason[] => recs.map((r) => ({ cause: "inconclusive", med: r.med }));

/** 777 / 888 records covering the day. A missing start counts as covering it. */
function inconclusiveOn(p: PreparedMeds, day: number): Rec[] {
  return p.inconclusive.filter((r) => r.start === null || (r.start <= day && day <= (r.end ?? Infinity)));
}

/** 777 / 888 records started on or before the day (or with an unknown start). */
function inconclusiveBefore(p: PreparedMeds, day: number): Rec[] {
  return p.inconclusive.filter((r) => r.start === null || r.start <= day);
}

/** 777 / 888 records that can overlap the range from `from` to the day. */
function inconclusiveWithin(p: PreparedMeds, from: number | null, day: number): Rec[] {
  return inconclusiveBefore(p, day).filter((r) => from === null || r.end === null || r.end >= from);
}

/** An interval without the days before `from`. null = nothing left. */
const clipTo = (from: number | null, [s, e]: [number, number]): [number, number] | null => {
  const start = from === null ? s : Math.max(s, from);
  return start <= e ? [start, e] : null;
};

/**
 * The states as they count for a total from `from` on. A record that ended before
 * it is left out, or whatever is missing in it would make the total NA. Only days
 * are cut off, so which record supplies the dose on the remaining ones is the same.
 */
function statesWithin(states: StatedRec[], from: number | null, undatedFrom: number | null): StatedRec[] {
  if (from === null) return states;
  return states.flatMap(({ rec, state }): StatedRec[] => {
    if (state.interval) {
      const interval = clipTo(from, state.interval);
      return interval ? [{ rec, state: { ...state, interval, days: interval[1] - interval[0] + 1 } }] : [];
    }
    if (rec.start !== null) return [{ rec, state }];
    // Start unknown, but over before the range.
    if (rec.end !== null) return rec.end < from && rec.med.stopped !== false ? [] : [{ rec, state }];
    // Undated past use: before `undatedFrom`, but not known when.
    if (rec.med.sourceForm === PAST_FORM) {
      if (undatedFrom !== null && from >= undatedFrom) return [];
      if (state.days !== null) return [{ rec, state: { ...state, days: null, cause: "undatedBeforeRange" } }];
    }
    return [{ rec, state }];
  });
}

function currentUse(states: StatedRec[], covering: Rec[]): Measure<0 | 1> {
  if (states.some((s) => s.state.active === true)) return known(1);
  const reasons = [...inconclusiveReasons(covering), ...states.filter((s) => s.state.active === null).map(because)];
  return reasons.length > 0 ? na(reasons) : known(0);
}

function classHistory(states: StatedRec[], current: Measure<0 | 1>, before: Rec[]): Measure<History> {
  if (current.value === 1) return known("ongoing");
  // ongoing vs past (vs never) cannot be determined
  if (current.value === null) return na(current.reasons);
  if (states.some((s) => s.state.started === true)) return known("past");
  const reasons = [...inconclusiveReasons(before), ...states.filter((s) => s.state.started === null).map(because)];
  return reasons.length > 0 ? na(reasons) : known("never");
}

function contribution(
  { med }: Rec,
  periods: [number, number][] | null,
  days: number,
  cls: ExposureClass,
  table: DoseTable,
): Contribution {
  const { mg, compliance } = effectiveDailyDose(med);
  const dose = dailyDose(med, cls, table);
  return {
    med,
    periods: periods && periods.map(([s, e]) => ({ start: dayToDate(s), end: dayToDate(e) })),
    days,
    mgPerDay: mg,
    factor: doseFactor(med, cls, table),
    compliance,
    prescribed: dose.prescribed === null ? null : dose.prescribed * days,
    taken: dose.taken === null ? null : dose.taken * days,
    prescribedCause: dose.prescribedCause,
    takenCause: dose.takenCause,
  };
}

/** Exposure of one class on known days only, per record: see DocumentedPart. `states` as from statesWithin. */
function knownUse(
  states: StatedRec[],
  from: number | null,
  cls: ExposureClass,
  day: number,
  table: DoseTable,
): { days: number; contributions: Contribution[] } {
  const dated: DatedRec[] = [];
  const undated: { rec: Rec; days: number }[] = [];
  for (const { rec, state } of states) {
    if (state.started !== true) continue;
    if (state.interval) dated.push({ rec, interval: state.interval });
    else if (state.days !== null) undated.push({ rec, days: state.days });
    else if (rec.start !== null) {
      // Ongoing past the last contact: known up to it. End unusable: only the first dose is known.
      const end = rec.end !== null && rec.end >= rec.start ? Math.min(rec.end, day) : rec.start;
      const interval = clipTo(from, [rec.start, end]);
      if (interval) dated.push({ rec, interval });
    }
  }
  const supplied = suppliedPeriods(dated);
  return {
    days: unionDays(dated.map((d) => d.interval)) + undated.reduce((sum, u) => sum + u.days, 0),
    contributions: [
      ...dated.map(({ rec }) => {
        const periods = supplied.get(rec) ?? [];
        return contribution(rec, periods, periodDays(periods), cls, table);
      }),
      ...undated.map(({ rec, days }) => contribution(rec, null, days, cls, table)),
    ],
  };
}

/** Later records of the same drug supply the dose on every day of this one. */
export const isReplaced = (c: Contribution) => c.periods?.length === 0;

/** Sum of the known doses. null: there is none. */
function knownSum(contributions: Contribution[], kind: "prescribed" | "taken"): number | null {
  // A fully replaced record must not turn "none known" into 0.
  const values = contributions.flatMap((c) => (c[kind] === null || isReplaced(c) ? [] : [c[kind]]));
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) : null;
}

function classExposure(
  p: PreparedMeds,
  states: StatedRec[],
  current: Measure<0 | 1>,
  cls: ExposureClass,
  day: number,
  table: DoseTable,
  opts: ExposureOptions,
): ClassExposure {
  const covering = inconclusiveOn(p, day);
  const before = inconclusiveBefore(p, day);
  const started = states.filter((s) => s.state.started === true);
  // For the totals (days and cumulative doses) only.
  const from = opts.from ? dayNumber(opts.from) : null;
  const within = statesWithin(states, from, opts.undatedFrom ? dayNumber(opts.undatedFrom) : null);
  const counted = within.filter((s) => s.state.started === true);

  // Days unknown: affects days and both cumulative doses alike.
  const dayReasons = [
    ...inconclusiveReasons(inconclusiveWithin(p, from, day)),
    ...within.filter((s) => s.state.started === null || (s.state.started && s.state.days === null)).map(because),
  ];
  const dated = counted.flatMap(({ rec, state }) => (state.interval ? [{ rec, interval: state.interval }] : []));
  // Undated records (duration only) are assumed not to overlap and are added on top.
  const undated = counted.filter(({ state }) => !state.interval && state.days !== null);
  const days =
    dayReasons.length > 0
      ? na<number>(dayReasons)
      : known(unionDays(dated.map((d) => d.interval)) + undated.reduce((sum, s) => sum + s.state.days!, 0));

  const supplies: [Rec, number][] = [
    ...suppliedDays(dated),
    ...undated.map(({ rec, state }): [Rec, number] => [rec, state.days!]),
  ];
  // For each drug, the latest-started active record supplies the dose on the day.
  const activeByDrug = new Map(started.filter((s) => s.state.active).map((s) => [s.rec.med.medId, s.rec]));
  const onDay: [Rec, number][] = [...activeByDrug.values()].map((r) => [r, 1]);
  const onDayReasons = [
    ...inconclusiveReasons(covering),
    ...states.filter((s) => s.state.active === null && s.state.started !== false).map(because),
  ];

  const total = (supplied: [Rec, number][], kind: "prescribed" | "taken", blocked: Reason[]): Measure => {
    const reasons = [...blocked];
    let sum = 0;
    for (const [rec, n] of supplied) {
      const dose = dailyDose(rec.med, cls, table);
      const daily = dose[kind];
      if (daily === null) reasons.push({ cause: dose[`${kind}Cause`]!, med: rec.med });
      else sum += daily * n;
    }
    return reasons.length > 0 ? na(reasons) : known(sum);
  };

  const knownPart = knownUse(within, from, cls, day, table);
  const contributions = {
    cumulative: knownPart.contributions,
    onDay: onDay.map(([rec, n]) => contribution(rec, [[day, day]], n, cls, table)),
  };
  return {
    cumulativePrescribed: total(supplies, "prescribed", dayReasons),
    cumulativeTaken: total(supplies, "taken", dayReasons),
    prescribedOnDay: current.value === 0 ? known(0) : total(onDay, "prescribed", onDayReasons),
    takenOnDay: current.value === 0 ? known(0) : total(onDay, "taken", onDayReasons),
    days,
    history: classHistory(states, current, before),
    documented: {
      days: knownPart.days,
      prescribed: knownSum(contributions.cumulative, "prescribed"),
      taken: knownSum(contributions.cumulative, "taken"),
      prescribedOnDay: knownSum(contributions.onDay, "prescribed"),
      takenOnDay: knownSum(contributions.onDay, "taken"),
      used: started.length > 0,
    },
    contributions,
  };
}

function statesOn(recs: Rec[], day: number, opts: ExposureOptions): StatedRec[] {
  const undatedFrom = opts.undatedFrom ? dayNumber(opts.undatedFrom) : null;
  return recs.map((rec) => ({ rec, state: stateOn(rec, day, undatedFrom) }));
}

/** The exposure of one class. Only the antipsychotics have a choice of table. */
export const exposureOf = (m: ExposureMeasures, cls: ExposureClass, table: DoseTable): ClassExposure =>
  cls === "ap" ? m.ap[table] : m[cls];

/** All derived measures on a date. */
export function measuresAt(p: PreparedMeds, date: string, age: AgeReference | null, opts: ExposureOptions): ExposureMeasures {
  const day = dayNumber(date);
  const covering = inconclusiveOn(p, day);
  const perClass = <T>(f: (k: ClassPrefix) => T) =>
    Object.fromEntries(CLASS_KEYS.map((k) => [k, f(k)])) as Record<ClassPrefix, T>;
  const states = perClass((k) => statesOn(p.byClass[k], day, opts));
  const current = perClass((k) => currentUse(states[k], covering));
  const exposure = (cls: ExposureClass, table: DoseTable) => classExposure(p, states[cls], current[cls], cls, day, table, opts);

  const all = CLASS_KEYS.flatMap((k) => states[k]);
  const started = all.filter((s) => s.state.started === true);
  const unknownStart = all.filter((s) => s.state.started === null).map(because);

  let ever: Measure<0 | 1>;
  if (started.length > 0) ever = known(1);
  else {
    const reasons = [...inconclusiveReasons(inconclusiveBefore(p, day)), ...unknownStart];
    ever = reasons.length > 0 ? na(reasons) : known(0);
  }

  let ageFirst: Measure;
  if (ever.value === 0) ageFirst = na([{ cause: "neverPrescribed", med: null }]);
  else if (ever.value === null) ageFirst = na(ever.reasons);
  else {
    const reasons: Reason[] = [
      ...unknownStart,
      ...started.filter((s) => s.rec.start === null).map((s): Reason => ({ cause: "startUnknown", med: s.rec.med })),
    ];
    if (!age) reasons.push({ cause: "ageUnknown", med: null });
    if (reasons.length > 0 || !age) ageFirst = na(reasons);
    else {
      const first = Math.min(...started.map((s) => s.rec.start!));
      ageFirst = known(age.ageMonths / 12 + (first - dayNumber(age.date)) / DAYS_PER_YEAR);
    }
  }

  return {
    inconclusive: covering.length > 0,
    current,
    uses: perClass((k) =>
      states[k].filter((s) => s.state.started === true).map(({ rec, state }): Use => ({ med: rec.med, state })),
    ),
    ap: { standard: exposure("ap", "standard"), leucht: exposure("ap", "leucht") },
    bzd: exposure("bzd", "standard"),
    ad: exposure("ad", "standard"),
    everPsychotropic: ever,
    ageFirstPsychotropic: ageFirst,
  };
}

/* ------------------------------------------------------------------ breakdown */

export interface DrugGroup {
  medId: number;
  /** In start order. */
  records: Contribution[];
  days: number;
  /** Known equivalent mg, or days. null = no record has a known dose. */
  amount: number | null;
}

/** Contributions per drug (med_id, like the superseding rule): largest first, unknown amounts last. */
export function groupByDrug(contributions: Contribution[], kind: "prescribed" | "taken" | "days"): DrugGroup[] {
  return [...new Set(contributions.map((c) => c.med.medId))]
    .map((medId) => {
      const records = contributions.filter((c) => c.med.medId === medId);
      const days = records.reduce((sum, c) => sum + c.days, 0);
      return { medId, records, days, amount: kind === "days" ? days : knownSum(records, kind) };
    })
    .sort((a, b) => (b.amount ?? -1) - (a.amount ?? -1));
}

export interface DosePeriod {
  contribution: Contribution;
  /** null = undated. */
  period: Window | null;
  days: number;
  /** Equivalent mg in this period. null = unknown. */
  amount: number | null;
}

/** The dose history of one drug: the periods of its records in date order, undated ones first. They never overlap. */
export function dosePeriods(records: Contribution[], kind: "prescribed" | "taken"): DosePeriod[] {
  return records
    .flatMap((c): DosePeriod[] =>
      c.periods === null
        ? [{ contribution: c, period: null, days: c.days, amount: c[kind] }]
        : c.periods.map((period) => {
            const days = dayNumber(period.end) - dayNumber(period.start) + 1;
            return { contribution: c, period, days, amount: c[kind] === null ? null : (c[kind] / c.days) * days };
          }),
    )
    .sort((a, b) => (a.period?.start ?? "").localeCompare(b.period?.start ?? ""));
}

/** The dated records with the earliest start, of any class. */
export function firstUses(uses: ExposureMeasures["uses"]): Use[] {
  const dated = CLASS_KEYS.flatMap((k) => uses[k]).flatMap((use) => {
    const start = cleanMedDate(use.med.start).date;
    return start ? [{ use, start }] : [];
  });
  const first = dated.reduce<string | null>((min, d) => (min === null || d.start < min ? d.start : min), null);
  return dated.filter((d) => d.start === first).map((d) => d.use);
}

/* ------------------------------------------------------------------ curve */

export interface CurvePoint {
  date: string;
  /** null = NA. */
  prescribed: number | null;
  taken: number | null;
  documented: number;
  /** Dose on the date itself. It holds until the next point. null = NA. */
  prescribedOnDay: number | null;
  takenOnDay: number | null;
  /** Known part of the prescribed dose on the date. null = none known. */
  documentedOnDay: number | null;
}

/**
 * Cumulative and daily dose over the window. Totals are linear between
 * breakpoints (a record starting or ending), and a total can only turn NA between
 * two adjacent days that are both breakpoints. The daily dose only changes at a
 * breakpoint. So these points describe both exactly. With `opts.from`, the totals
 * are only meaningful from that date on, which is then a point as well.
 */
export function exposureCurve(
  p: PreparedMeds,
  cls: ExposureClass,
  w: Window,
  table: DoseTable,
  opts: ExposureOptions,
): CurvePoint[] {
  const lo = dayNumber(w.start);
  const hi = dayNumber(w.end);
  const days = new Set([lo, hi]);
  const add = (d: number) => {
    if (d >= lo && d <= hi) days.add(d);
  };
  for (const { start, end } of [...p.byClass[cls], ...p.inconclusive]) {
    if (start !== null) [start - 1, start].forEach(add);
    if (end !== null) [end, end + 1].forEach(add);
  }
  if (opts.undatedFrom) {
    const from = dayNumber(opts.undatedFrom);
    [from - 1, from].forEach(add);
  }
  if (opts.from) add(dayNumber(opts.from));
  return [...days]
    .sort((a, b) => a - b)
    .map((day) => {
      const states = statesOn(p.byClass[cls], day, opts);
      const e = classExposure(p, states, currentUse(states, inconclusiveOn(p, day)), cls, day, table, opts);
      return {
        date: dayToDate(day),
        prescribed: e.cumulativePrescribed.value,
        taken: e.cumulativeTaken.value,
        documented: e.documented.prescribed ?? 0,
        prescribedOnDay: e.prescribedOnDay.value,
        takenOnDay: e.takenOnDay.value,
        documentedOnDay: e.documented.prescribedOnDay,
      };
    });
}

/** A stretch of the window with one daily dose. */
export interface DoseStep {
  start: string;
  /** Start of the next step, or the end of the window. */
  end: string;
  /** Daily doses as in CurvePoint: null = NA. */
  prescribed: number | null;
  taken: number | null;
  documented: number | null;
}

/** The steps of the daily dose. Points without a change are merged. */
export function doseSteps(points: CurvePoint[]): DoseStep[] {
  const steps: DoseStep[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const { date, prescribedOnDay: prescribed, takenOnDay: taken, documentedOnDay: documented } = points[i];
    const end = points[i + 1].date;
    const last = steps.at(-1);
    if (last && last.prescribed === prescribed && last.taken === taken && last.documented === documented) last.end = end;
    else steps.push({ start: date, end, prescribed, taken, documented });
  }
  return steps;
}

/**
 * Whether the dose taken is the one prescribed on every point, as shown (`format`). False without
 * any dose, where there is nothing to compare, and where the dose taken is NA.
 */
export function takenAsPrescribed(points: CurvePoint[], dose: "total" | "day", format: (n: number) => string): boolean {
  const pairs = points
    .map((p) => (dose === "total" ? [p.prescribed, p.taken] : [p.prescribedOnDay, p.takenOnDay]))
    .filter(([prescribed]) => prescribed !== null && prescribed !== 0);
  return pairs.length > 0 && pairs.every(([prescribed, taken]) => taken !== null && format(taken) === format(prescribed!));
}

/* ------------------------------------------------------------------ text */

const CAUSE_TEXT: Record<Cause, (m: MedRow) => string> = {
  ongoingPastContact: (m) => `ongoing at last contact (${m.end}), unknown after`,
  endUnknown: (m) => `started ${m.start}, end date unknown`,
  endBeforeStart: () => "end date is before start date",
  startUnknown: () => "start date unknown",
  undatedEarlier: () => "undated past use: may not have started yet",
  undatedNoDuration: () => "undated past use, duration unknown",
  undatedBeforeRange: () => "undated past use: may lie before the range",
  inconclusive: (m) => `medications not known (code ${m.medId})`,
  missingDose: () => "dose missing",
  missingFrequency: () => "frequency missing (intermittent use)",
  noEquivalent: () => "no dose equivalent for this drug",
  missingCompliance: () => "compliance missing",
  neverPrescribed: () => "never prescribed",
  ageUnknown: () => "age not available",
};

export const causeText = (cause: Cause, med: MedRow | null) => CAUSE_TEXT[cause](med ?? ({} as MedRow));

/** First of the names in "quetiapine/Seroquel". */
export const drugName = (med: MedRow) => med.medName.split("/")[0].trim();

/** "quetiapine: compliance missing", without repeats. */
export function reasonTexts(reasons: Reason[]): string[] {
  const texts = reasons.map(({ cause, med }) => {
    const text = causeText(cause, med);
    return med && cause !== "inconclusive" ? `${drugName(med)}: ${text}` : text;
  });
  return [...new Set(texts)];
}
