/**
 * Schizotypal personality disorder (scid5_schizotypal_personality_sciddpq), rated at screening only. Pure.
 *
 * Its codes differ from those of the main SCID: 0 absent, 1 subthreshold, 2 threshold, 3 "?".
 */

import { cleanMedDate } from "../medications";
import { type Rating, type ScidData, type State, valueAt } from "./evaluate";

export const SCHIZOTYPAL_FORM = "scid5_schizotypal_personality_sciddpq";

const full = (name: string) => `chrschizotypal_${name}`;

const CRITERIA: Record<string, string> = {
  szt22a1: "Ideas of reference",
  szt22a2: "Odd beliefs or magical thinking",
  szt22a3: "Unusual perceptions",
  szt22a4: "Odd thinking and speech",
  szt22a5: "Suspicious or paranoid",
  szt22a6: "Inappropriate or constricted affect",
  szt22a7: "Odd behavior or appearance",
  szt22a8: "No close friends",
  szt22a9: "Excessive social anxiety",
};
/** Worked out by the form from the paranoid items: the highest of them. */
export const SUSPICIOUS = full("szt22a5");

const PARANOID: Record<string, string> = {
  par00a1: "Suspects being exploited or deceived",
  par00a2: "Doubts the loyalty of friends",
  par00a3: "Reluctant to confide",
  par00a4: "Reads threats into remarks",
  par00a7: "Suspects partner of infidelity",
};

/** Of the 9 criteria. */
const NEEDED = 5;

const RATINGS: Record<string, Rating> = { "0": "absent", "1": "subthreshold", "2": "threshold", "3": "unclear" };

export interface NotedItem {
  field: string;
  label: string;
  rating: Rating | null;
  /** What the interviewer wrote. */
  note: string | null;
}

export interface Schizotypal {
  state: State;
  /** Why it isn't met, or can't be said. */
  reason: string | null;
  /** Variable that settles it. */
  field: string;
  count: { n: number; of: number; needed: number };
  criteria: NotedItem[];
  /** Behind the criterion SUSPICIOUS. */
  paranoid: NotedItem[];
}

/** Most notes only say that there is none. */
function noteOf(data: ScidData, name: string): string | null {
  const note = valueAt(data, full(`${name}_notes`));
  return note === null || /^(n\/?a|none|no|nil|no notes?|[-–.\s]*)\.?$/i.test(note) ? null : note;
}

const rated = (data: ScidData, items: Record<string, string>): NotedItem[] =>
  Object.entries(items).map(([name, label]) => ({
    field: full(name),
    label,
    rating: RATINGS[valueAt(data, full(name)) ?? ""] ?? null,
    note: noteOf(data, name),
  }));

function resultOf(data: ScidData, n: number, of: number): Pick<Schizotypal, "state" | "reason" | "field"> {
  const [result, exclusion] = [valueAt(data, full("summ")), valueAt(data, full("other_dx"))];
  if (result === "1") return { state: "met", reason: null, field: full("summ") };
  if (n >= NEEDED) {
    const field = full("other_dx");
    if (exclusion === "1") return { state: "notMet", reason: "Criterion B: better explained by another disorder", field };
    // The form's result is then "no".
    if (exclusion === "3") return { state: "unclear", reason: "Criterion B: inadequate information", field };
    if (exclusion === null) return { state: "notAssessed", reason: "Criterion B isn’t recorded", field };
  }
  return result === "0"
    ? { state: "notMet", reason: `${n} of ${of} criteria, needs ${NEEDED}`, field: full("threshold_2") }
    : { state: "notAssessed", reason: "Not all criteria are rated", field: full("threshold_2") };
}

/** null if nothing is rated. */
export function evaluateSchizotypal(data: ScidData): Schizotypal | null {
  const criteria = rated(data, CRITERIA);
  const paranoid = rated(data, PARANOID);
  if ([...criteria, ...paranoid].every((i) => i.rating === null)) return null;
  const n = criteria.filter((c) => c.rating === "threshold").length;
  return {
    ...resultOf(data, n, criteria.length),
    count: { n, of: criteria.length, needed: NEEDED },
    criteria,
    paranoid,
  };
}

/** The visit at which it was rated. */
export function findSchizotypal(values: Record<string, ScidData>): (Schizotypal & { event: string; date: string | null }) | null {
  for (const [event, data] of Object.entries(values)) {
    const result = evaluateSchizotypal(data);
    if (result) return { ...result, event, date: cleanMedDate(valueAt(data, full("interview_date"))).date };
  }
  return null;
}
