/**
 * What the PSYCHS of one visit says (pure: one visit in, no subject and no database, so that the same rules can be
 * run over a whole study).
 *
 * The status is the one that the form worked out. The totals are added up from the ratings: the study's own
 * (forms_derived.calculated_outcomes) are missing for some visits.
 */

import { missingReasonAt, numberAt, type RecordData, valueAt } from "../record-values";
import {
  CRITERIA_OF_STATUS,
  psychsVar,
  type ScoreKey,
  SCORES,
  type Status,
  STATUS_CODES,
  SYMPTOMS,
  type Version,
  VERSIONS,
} from "./catalog";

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
}

/* ----------------------------------------------------------------- ratings */

function ratingsOf(data: RecordData, version: Version): SymptomRating[] {
  const at = (name: string) => numberAt(data, psychsVar(version, name));
  const screening = version === "screening";
  return SYMPTOMS.map(({ n }) => ({
    n,
    severity: at(`${n}d1`),
    frequency: at(`${n}d2`),
    sinceLast: screening ? null : at(`${n}c1`),
    lifetime: screening ? at(`${n}a1`) : null,
    pastYear: screening ? at(`${n}b0`) : null,
  }));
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
const product = ({ severity, frequency }: SymptomRating) =>
  severity === 0 ? 0 : severity === null || frequency === null ? null : severity * frequency;

/** The parts of a score, in the order of its groups. null for a group that isn't rated completely. */
export function partsOf(ratings: SymptomRating[], key: ScoreKey): (number | null)[] {
  const { groups, timesFrequency } = SCORES[key];
  return groups.map((group) => {
    const values = group.map((n) => (timesFrequency ? product(ratings[n - 1]) : ratings[n - 1].severity));
    return values.some((v) => v === null) ? null : Math.max(...(values as number[]));
  });
}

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
