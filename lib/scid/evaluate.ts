/**
 * What a SCID record says about each diagnosis (pure: one record in, no subject and no database, so that
 * the same rules can be run over a whole study).
 *
 * The interviewer's results are never worked out again, only read. What a result is based on is counted
 * from the items, because one of the form's own totals is wrong (see sectionCount).
 */

import { checkboxKey, isChecked, isMissingCode } from "../choices";
import {
  type CriteriaSection,
  type Detail,
  type Diagnosis,
  DIAGNOSES,
  type Episode,
  type Gate,
  type Item,
  MOOD_KIND,
  PSYCHOTIC_SYMPTOMS,
  scidVar,
} from "./catalog";

/**
 * All values of one visit. Not the form's record alone: ProNET's checkboxes are stored apart from it, in the
 * "uncategorized" row of the event (getSubjectValues merges them).
 */
export type ScidData = Record<string, unknown>;

export type Rating = "absent" | "subthreshold" | "threshold" | "unclear";

/** "unclear" = coded "?", inadequate information. "notAssessed" = nothing recorded that settles it. */
export type State = "met" | "notMet" | "unclear" | "notAssessed";

export interface Outcome {
  key: string;
  state: State;
  /** null = the form doesn't say. Only for a diagnosis that is met. */
  time: "current" | "past" | null;
  /** Severity, remission, type. */
  details: string[];
  /** Why it isn't met, or is unclear. */
  reason: string | null;
  /** The number of criteria, where that is the result (use disorders). */
  count: { n: number; of: number; needed: number } | null;
  /** Variable that settles it. If nothing does, the one that would hold the result. */
  field: string;
  /** Not met in one period, while the other one wasn't assessed. */
  partial: boolean;
}

/** A recorded value. null for blanks and codes such as −3, −9, −99 and "NaN" (a formula without its inputs). */
export function valueAt(data: ScidData, field: string): string | null {
  const v = data[field];
  if (v === undefined || v === null || isMissingCode(v)) return null;
  const text = String(v).trim();
  return text === "" || text === "NaN" || text === "-99" ? null : text;
}

/** The same for a variable of the main SCID, without its prefix. */
export const valueOf = (data: ScidData, name: string) => valueAt(data, scidVar(name));

const numberOf = (data: ScidData, name: string): number | null => {
  const v = valueOf(data, name);
  return v === null || !Number.isFinite(Number(v)) ? null : Number(v);
};

const isTicked = (data: ScidData, name: string, option: string) => isChecked(data[checkboxKey(scidVar(name), option)]);

const RATINGS: Record<string, Rating> = { "1": "absent", "2": "subthreshold", "3": "threshold", "4": "unclear" };

export const ratingOf = (data: ScidData, name: string): Rating | null => RATINGS[valueOf(data, name) ?? ""] ?? null;

/* ------------------------------------------------------------------ counts */

export interface SectionCount {
  /** Symptoms coded 3. */
  n: number;
  of: number;
  needed: number;
  /** The form's own total, if it is another number. */
  formTotal: number | null;
}

/**
 * Symptoms coded 3 in a section, or null if they weren't assessed. Counted from the items: the form's total of
 * the current manic symptoms (a67) adds one of them, a61, twice.
 */
export function sectionCount(data: ScidData, { count }: CriteriaSection): SectionCount | null {
  if (!count) return null;
  const ratings = count.items.map((i) => ratingOf(data, i.field));
  if (ratings.every((r) => r === null)) return null;
  const n = ratings.filter((r) => r === "threshold").length;
  const total = numberOf(data, count.total);
  const kind = MOOD_KIND[count.total];
  const onlyIrritable = kind && valueOf(data, kind.irritable) === "1" && valueOf(data, kind.elevated) !== "1";
  return {
    n,
    of: count.items.length,
    needed: count.needed + (onlyIrritable ? 1 : 0),
    formTotal: total === null || total === n ? null : total,
  };
}

/* ---------------------------------------------------------------- outcomes */

type Verdict = Pick<Outcome, "state" | "reason" | "field" | "count">;

const itemLabel = (diagnosis: Diagnosis, field: string) =>
  diagnosis.criteria.flatMap((s) => s.items).find((i) => i.field === field)?.label ?? field;

/** The first thing that rules it out; else the first that leaves it open. */
function checkGates(data: ScidData, diagnosis: Diagnosis, gates: Gate[]): Pick<Outcome, "state" | "reason" | "field"> | null {
  let open: Pick<Outcome, "state" | "reason" | "field"> | null = null;
  for (const gate of gates) {
    if (typeof gate === "string") {
      const rating = ratingOf(data, gate);
      const field = scidVar(gate);
      if (rating === "absent") return { state: "notMet", reason: `Coded absent: ${itemLabel(diagnosis, gate)}`, field };
      if (rating === "unclear")
        open ??= { state: "unclear", reason: `Inadequate information: ${itemLabel(diagnosis, gate)}`, field };
    } else if ("below" in gate) {
      const n = numberOf(data, gate.field);
      if (n !== null && n < gate.below) return { state: "notMet", reason: gate.why, field: scidVar(gate.field) };
    } else if (gate.box ? isTicked(data, gate.field, gate.is) : valueOf(data, gate.field) === gate.is) {
      return { state: "notMet", reason: gate.why, field: scidVar(gate.field) };
    }
  }
  return open;
}

function verdictOf(data: ScidData, diagnosis: Diagnosis, episode: Episode, index: number): Verdict {
  const field = scidVar(episode.field);
  const n = numberOf(data, episode.field);
  if (episode.needed !== undefined && n !== null) {
    const of = diagnosis.criteria[index].items.length;
    const met = n >= episode.needed;
    return {
      state: met ? "met" : "notMet",
      reason: met ? null : `${n} of ${of} criteria, needs ${episode.needed}`,
      field,
      count: { n, of, needed: episode.needed },
    };
  }
  if (episode.needed === undefined && n === 3) return { state: "met", reason: null, field, count: null };
  // What stands in the way says more than the result itself.
  const gate = checkGates(data, diagnosis, episode.ruledOutBy);
  if (gate?.state === "notMet") return { ...gate, count: null };
  if (n !== null && n !== 4) return { state: "notMet", reason: "Not all criteria are coded 3", field, count: null };
  if (n === 4) return { state: "unclear", reason: "Inadequate information", field, count: null };
  return gate ? { ...gate, count: null } : { state: "notAssessed", reason: null, field, count: null };
}

function detailText(data: ScidData, { field, labels, box }: Detail): string[] {
  if (box)
    return Object.keys(labels)
      .filter((o) => isTicked(data, field, o))
      .map((o) => labels[o]);
  const label = labels[valueOf(data, field) ?? ""];
  return label ? [label] : [];
}

/** DSM-5: 2–3 criteria are mild, 4–5 moderate, 6 or more severe. */
const severityOfUse = (n: number) => (n >= 6 ? "Severe" : n >= 4 ? "Moderate" : "Mild");

function timeOf(data: ScidData, { time, currentIf }: Episode): Outcome["time"] {
  if (time || !currentIf) return time;
  // An empty box can also mean that nobody filled it in.
  if (currentIf.box) return isTicked(data, currentIf.field, "1") ? "current" : null;
  const rating = ratingOf(data, currentIf.field);
  return rating === "threshold" ? "current" : rating === "absent" ? "past" : null;
}

export function evaluateDiagnosis(data: ScidData, diagnosis: Diagnosis): Outcome {
  const verdicts = diagnosis.episodes.map((e, i) => verdictOf(data, diagnosis, e, i));
  const met = verdicts.findIndex((v) => v.state === "met");
  if (met >= 0) {
    const episode = diagnosis.episodes[met];
    const { count } = verdicts[met];
    return {
      key: diagnosis.key,
      ...verdicts[met],
      time: timeOf(data, episode),
      details: [...(count ? [severityOfUse(count.n)] : []), ...(episode.details ?? []).flatMap((d) => detailText(data, d))],
      partial: false,
    };
  }
  const verdict = (["unclear", "notMet", "notAssessed"] as const).map((s) => verdicts.find((v) => v.state === s)).find(Boolean)!;
  return {
    key: diagnosis.key,
    ...verdict,
    time: null,
    details: [],
    partial: verdict.state === "notMet" && verdicts.some((v) => v.state === "notAssessed"),
  };
}

/** Every diagnosis of the form, by key. */
export const evaluateScid = (data: ScidData): Record<string, Outcome> =>
  Object.fromEntries(DIAGNOSES.map((d) => [d.key, evaluateDiagnosis(data, d)]));

/* --------------------------------------------------------------- the record */

const RATED: Item[] = [
  ...DIAGNOSES.flatMap((d) => d.criteria.flatMap((s) => s.items)),
  ...PSYCHOTIC_SYMPTOMS.flatMap((g) => g.items),
];

/** Whether anything was rated. Many records only say that the form is missing. */
export const hasRatings = (data: ScidData): boolean => RATED.some((i) => ratingOf(data, i.field) !== null);

const MISSING_REASONS: Record<string, string> = {
  M1: "Refused",
  M2: "No show",
  M3: "Not done by staff",
  M4: "Circumstances",
  M5: "Dropped out",
};

/** Why a visit has no SCID, in a few words. */
export function missingReason(data: ScidData): string | null {
  if (valueOf(data, "missing") !== "1") return null;
  return MISSING_REASONS[valueOf(data, "missing_spec") ?? ""] ?? "No reason given";
}
