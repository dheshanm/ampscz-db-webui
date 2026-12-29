/** A subject's PSYCHS interviews side by side (pure). */

import { parseEvent } from "../events";
import { dateAt, type RecordData } from "../record-values";
import { orderVisits } from "../visits";
import { psychsVar, SCHEDULE } from "./catalog";
import { evaluatePsychs, missingReason, type PsychsResult } from "./evaluate";

export interface PsychsVisit {
  event: string;
  /** Date of the interview. */
  date: string | null;
  /** Set if nothing is rated: why, as far as recorded. */
  missing: string | null;
  result: PsychsResult | null;
}

/**
 * Visits with ratings, and between them the planned ones without: they are gaps in the course. Later ones are left
 * out, since they may be still to come.
 * @param values the subject's values by event (getSubjectValues)
 */
export function psychsHistory(values: Record<string, RecordData>): PsychsVisit[] {
  const rated = Object.entries(values).flatMap(([event, data]): PsychsVisit[] => {
    const result = evaluatePsychs(data);
    return result ? [{ event, date: dateAt(data, psychsVar(result.version, "interview_date")), missing: null, result }] : [];
  });
  const have = new Set(rated.map((v) => v.event));
  const arms = new Set(rated.map((v) => parseEvent(v.event).arm));
  const gaps = [...arms]
    .flatMap((arm) => (SCHEDULE[arm ?? 0] ?? []).map((timepoint) => `${timepoint}_arm_${arm}`))
    .filter((event) => !have.has(event))
    .map((event): PsychsVisit => ({
      event,
      date: null,
      missing: missingReason(values[event] ?? {}) ?? "No ratings recorded",
      result: null,
    }));
  const visits = orderVisits([...rated, ...gaps]);
  return visits.slice(
    visits.findIndex((v) => v.result),
    visits.findLastIndex((v) => v.result) + 1,
  );
}
