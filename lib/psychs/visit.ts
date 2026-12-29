/** The PSYCHS of one visit next to an earlier one, for the summary above its forms (pure). */

import type { RecordData } from "../record-values";
import { type PsychsForm, type ScoreKey, VERSIONS } from "./catalog";
import type { PsychsResult, SymptomRating } from "./evaluate";
import { psychsHistory } from "./history";

export interface PsychsVisitSummary {
  result: PsychsResult;
  /** The other form of the interview. */
  otherForm: PsychsForm;
  /** What it can be compared with: the last visit before it with ratings, then the first one if that is another. */
  earlier: EarlierVisit[];
  /** All visits from the first to the last one with ratings, with the gaps between them. */
  course: CourseVisit[];
}

/** The totals of a visit. */
export interface CourseVisit {
  event: string;
  /** The same part of the interview at that visit. null = no ratings. */
  form: PsychsForm | null;
  scores: Record<ScoreKey, number | null> | null;
  nRated: number;
}

export interface EarlierVisit {
  event: string;
  result: PsychsResult;
}

/**
 * null if nothing is rated at the visit, or with another version of the form than this one.
 * @param values the subject's values by event (getSubjectValues)
 */
export function summarizePsychs(values: Record<string, RecordData>, event: string, form: string): PsychsVisitSummary | null {
  const visits = psychsHistory(values);
  const rated = visits.flatMap((v) => (v.result ? [{ event: v.event, result: v.result }] : []));
  const at = rated.findIndex((v) => v.event === event);
  if (at === -1) return null;
  const { result } = rated[at];
  const { forms } = VERSIONS[result.version];
  if (!(forms as readonly string[]).includes(form)) return null;
  const earlier = at === 0 ? [] : at === 1 ? [rated[0]] : [rated[at - 1], rated[0]];
  return {
    result,
    otherForm: forms[0] === form ? forms[1] : forms[0],
    earlier,
    course: visits.map(({ event, result: r }) => ({
      event,
      form: r && VERSIONS[r.version].forms[forms[0] === form ? 0 : 1],
      scores: r && r.scores,
      nRated: r?.nRated ?? 0,
    })),
  };
}

/** Highest severity over the longer time frame of the visit (ever, or since the previous one), if it is higher. */
export function longerPeak({ severity, sinceLast, lifetime }: SymptomRating): number | null {
  const longer = lifetime ?? sinceLast;
  return severity !== null && longer !== null && longer > severity ? longer : null;
}
