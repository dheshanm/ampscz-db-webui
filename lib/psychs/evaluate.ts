/**
 * What the PSYCHS of one visit says (pure: one visit in, no subject and no database, so that the same rules can be
 * run over a whole study).
 *
 * The status is the one that the form worked out. The totals are added up from the ratings: the study's own
 * (forms_derived.calculated_outcomes) are missing for some visits.
 */

import { missingReasonAt, numberAt, type RecordData, valueAt } from "../record-values";
import {
  APSS_PARTS,
  BIPS_PARTS,
  CRITERIA,
  CRITERIA_OF_STATUS,
  type CriterionInfo,
  LIFETIME_PARTS,
  type Phase,
  PHASES,
  PSYCHOSIS_PARTS,
  psychsVar,
  type ScoreKey,
  SCORES,
  type Status,
  STATUS_CODES,
  SYMPTOMS,
  type Version,
  VERSIONS,
} from "./catalog";

/**
 * "afterPsychosis": from a psychosis on, the form sets the other criteria to 0 without looking at them.
 * "notAsked": this version of the form doesn't have it.
 */
export type CriterionState = "met" | "notMet" | "afterPsychosis" | "undetermined" | "notAsked";

export interface Criterion {
  state: CriterionState;
  /** If it is met: how it is doing, for those that have phases. */
  phase: Phase | null;
  /** If it is met: when, for a psychosis at a follow-up. */
  time: PsychosisTime | null;
  /** Full name of the variable that settles it. If nothing does, the first that would. */
  field: string;
}

export interface VisitCriterion extends Criterion {
  key: string;
  /** Symptoms (1–15) by which it is met, in the same phase. Empty if the form doesn't say. */
  symptoms: number[];
}

export interface SymptomRating {
  /** 1–15. */
  n: number;
  /** Past month, 0–6. null = not rated, which isn't 0. */
  severity: number | null;
  /** Past month, 0–6. */
  frequency: number | null;
  /** Highest severity since the previous visit. Follow-ups only. */
  sinceLast: number | null;
  /** Highest severity ever, and over the past year. Screening only. */
  lifetime: number | null;
  pastYear: number | null;
  /** What this symptom alone amounts to. */
  psychosis: Criterion;
  apss: Criterion;
  bips: Criterion;
}

/** At follow-ups: whether the psychosis is new, was present since the previous visit, or only before that. */
export type PsychosisTime = "first" | "sinceLast" | "earlier";

export interface PsychsResult {
  version: Version;
  /** One per symptom, in the order of SYMPTOMS. */
  ratings: SymptomRating[];
  nRated: number;
  status: Status;
  /** null if the status isn't psychosis, and at screening, where it means "ever". */
  psychosis: PsychosisTime | null;
  /** null = not all of the ratings it needs are there. */
  scores: Record<ScoreKey, number | null>;
  /** One per entry of CRITERIA. */
  criteria: VisitCriterion[];
}

/* ---------------------------------------------------------------- criteria */

/** Variables without their prefix: one, or one per phase. `psychosis`: whether one is met, now or earlier. */
function criterionOf(data: RecordData, version: Version, fields: readonly string[], psychosis: boolean): Criterion {
  const values = fields.map((f) => numberAt(data, psychsVar(version, f)));
  const met = values.indexOf(1);
  const state: CriterionState =
    met >= 0 ? "met" : values.some((v) => v !== 0) ? "undetermined" : psychosis ? "afterPsychosis" : "notMet";
  return {
    state,
    phase: met >= 0 && fields.length > 1 ? PHASES[met] : null,
    time: null,
    field: psychsVar(version, fields[Math.max(met, 0)]),
  };
}

/**
 * APSS or BIPS of one symptom. In a few ratings it once had the syndrome, but none of the phases is met: mostly
 * attenuated symptoms that are now at 6. That isn't "not met".
 */
function syndromeBy(data: RecordData, version: Version, n: number, key: "apss" | "bips", psychosis: boolean): Criterion {
  const parts = key === "apss" ? APSS_PARTS : BIPS_PARTS;
  const found = criterionOf(
    data,
    version,
    parts.map((p) => `${n}${p}`),
    psychosis,
  );
  const ever = numberAt(data, psychsVar(version, `${n}${LIFETIME_PARTS[key]}`)) === 1;
  return found.state === "notMet" && ever ? { ...found, state: "undetermined" } : found;
}

/** Of one symptom. The form tells "at this visit" from "ever", but not "for the first time" from "again". */
function psychosisBy(data: RecordData, version: Version, n: number): Criterion {
  const { ever, now } = PSYCHOSIS_PARTS[version === "screening" ? "screening" : "followUp"];
  const overall = criterionOf(data, version, [`${n}${ever}`], false);
  if (overall.state !== "met" || version === "screening") return overall;
  return { ...overall, time: numberAt(data, psychsVar(version, `${n}${now}`)) === 1 ? "sinceLast" : "earlier" };
}

function visitCriterion(data: RecordData, version: Version, info: CriterionInfo, ratings: SymptomRating[]): VisitCriterion {
  const { key, fields, symptomFields } = info;
  const none = { key, symptoms: [] };
  if (info.screeningOnly && version !== "screening")
    return { ...none, state: "notAsked", phase: null, time: null, field: psychsVar("screening", fields[0]) };
  const isPsychosis = key === "psychosis";
  const psychosis = numberAt(data, psychsVar(version, "ac1")) === 1;
  const found = criterionOf(data, version, fields, psychosis);
  if (found.state !== "met") return { ...none, ...found };
  if (isPsychosis) {
    const time = psychosisOf(data, version);
    const by = ratings.filter((r) => r.psychosis.state === "met" && (time === "earlier" || r.psychosis.time !== "earlier"));
    return { key, ...found, time, symptoms: by.map((r) => r.n) };
  }
  // The variable of the same phase, by symptom.
  const part = symptomFields?.[found.phase ? PHASES.indexOf(found.phase) : 0];
  const by = part ? SYMPTOMS.filter(({ n }) => numberAt(data, psychsVar(version, `${n}${part}`)) === 1) : [];
  return { key, ...found, symptoms: by.map((s) => s.n) };
}

/* ----------------------------------------------------------------- ratings */

function ratingsOf(data: RecordData, version: Version): SymptomRating[] {
  const at = (name: string) => numberAt(data, psychsVar(version, name));
  const screening = version === "screening";
  return SYMPTOMS.map(({ n }) => {
    const psychosis = psychosisBy(data, version, n);
    const isMet = psychosis.state === "met";
    return {
      n,
      severity: at(`${n}d1`),
      frequency: at(`${n}d2`),
      sinceLast: screening ? null : at(`${n}c1`),
      lifetime: screening ? at(`${n}a1`) : null,
      pastYear: screening ? at(`${n}b0`) : null,
      psychosis,
      apss: syndromeBy(data, version, n, "apss", isMet),
      bips: syndromeBy(data, version, n, "bips", isMet),
    };
  });
}

/** Highest severity since the previous visit, if the past month doesn't show it. */
export const peakOf = ({ severity, sinceLast }: SymptomRating): number | null =>
  severity !== null && sinceLast !== null && sinceLast > severity ? sinceLast : null;

/** The version of the form that was used at a visit. null if nothing is rated. */
export function versionOf(data: RecordData): Version | null {
  const counts = (Object.keys(VERSIONS) as Version[]).map(
    (version) => [version, SYMPTOMS.filter((s) => numberAt(data, psychsVar(version, `${s.n}d1`)) !== null).length] as const,
  );
  const [version, n] = counts.reduce((a, b) => (b[1] > a[1] ? b : a));
  return n > 0 ? version : null;
}

/* ------------------------------------------------------------------ scores */

/** Frequency only matters for a symptom that is there. */
export const productOf = ({ severity, frequency }: SymptomRating) =>
  severity === 0 ? 0 : severity === null || frequency === null ? null : severity * frequency;

export interface ScoreItem {
  /** null if its symptoms aren't all rated. */
  value: number | null;
  /** The symptoms (1–15) with that value: more than one if they are equal, none at 0. */
  from: number[];
}

/** What a score is added up from, in the order of its groups. */
export function itemsOf(ratings: SymptomRating[], key: ScoreKey): ScoreItem[] {
  const { groups, timesFrequency } = SCORES[key];
  return groups.map((group) => {
    const values = group.map((n) => (timesFrequency ? productOf(ratings[n - 1]) : ratings[n - 1].severity));
    if (values.some((v) => v === null)) return { value: null, from: [] };
    const value = Math.max(...(values as number[]));
    return { value, from: value === 0 ? [] : group.filter((_, i) => values[i] === value) };
  });
}

export const partsOf = (ratings: SymptomRating[], key: ScoreKey) => itemsOf(ratings, key).map((i) => i.value);

export function scoreOf(ratings: SymptomRating[], key: ScoreKey): number | null {
  const parts = partsOf(ratings, key);
  return parts.some((p) => p === null) ? null : (parts as number[]).reduce((a, b) => a + b, 0);
}

/* ------------------------------------------------------------------ status */

/**
 * AC.31. The form leaves it blank both for "never met criteria" and if it can't tell: only with all of its criteria
 * at 0 is it "never".
 */
export function statusOf(data: RecordData, version: Version): Status {
  const status = STATUS_CODES[valueAt(data, psychsVar(version, "ac31")) ?? ""];
  if (status) return status;
  return CRITERIA_OF_STATUS.every((c) => numberAt(data, psychsVar(version, c)) === 0) ? "never" : "undetermined";
}

function psychosisOf(data: RecordData, version: Version): PsychosisTime | null {
  if (version === "screening") return null;
  if (numberAt(data, psychsVar(version, "ac1_conv")) === 1) return "first";
  return numberAt(data, psychsVar(version, "ac1_curr")) === 1 ? "sinceLast" : "earlier";
}

/* --------------------------------------------------------------- the visit */

/** null if no symptom is rated. Many records only say that the form is missing. */
export function evaluatePsychs(data: RecordData): PsychsResult | null {
  const version = versionOf(data);
  if (!version) return null;
  const ratings = ratingsOf(data, version);
  const status = statusOf(data, version);
  return {
    version,
    ratings,
    nRated: ratings.filter((r) => r.severity !== null).length,
    status,
    psychosis: status === "psychosis" ? psychosisOf(data, version) : null,
    scores: { psychs: scoreOf(ratings, "psychs"), sips: scoreOf(ratings, "sips"), caarms: scoreOf(ratings, "caarms") },
    criteria: CRITERIA.map((c) => visitCriterion(data, version, c, ratings)),
  };
}

/** Why a visit has no PSYCHS, in a few words, as far as recorded. */
export function missingReason(data: RecordData): string | null {
  for (const { missing } of Object.values(VERSIONS)) {
    const reason = missingReasonAt(data, missing, { M6: "Not needed after a recent screening" });
    if (reason) return reason;
  }
  return null;
}
