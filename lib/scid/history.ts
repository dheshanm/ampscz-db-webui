/** A subject's SCIDs side by side (pure). */

import { cleanMedDate } from "../medications";
import { compareEvents, parseEvent } from "../events";
import { evaluateScid, hasRatings, missingReason, type Outcome, type ScidData, valueOf } from "./evaluate";

export interface ScidVisit {
  event: string;
  /** Date of the interview. */
  date: string | null;
  /** Set if there are no ratings: why, as far as recorded. */
  missing: string | null;
  outcomes: Record<string, VisitOutcome>;
}

export interface VisitOutcome extends Outcome {
  /**
   * If it isn't met at this visit: the last event at which it was. Shown next to this visit's result, also next to
   * "not met": a follow-up SCID asks for updates since the last one, so that past episodes are often skipped.
   */
  metEarlier: string | null;
}

/** Visits at which the study plans a SCID. Other events can have a record that only says "missing". */
const PLANNED = new Set(["baseline", "month_12", "month_24"]);
const isPlanned = (event: string) => PLANNED.has(parseEvent(event).timepoint);

/**
 * In the order of the schedule, with a conversion visit where its date puts it: most have a planned SCID after
 * them. Without a date it stays at the end.
 */
export function orderVisits<T extends { event: string; date: string | null }>(visits: T[]): T[] {
  const sorted = [...visits].sort((a, b) => compareEvents(a.event, b.event));
  const isConversion = (v: T) => parseEvent(v.event).timepoint === "conversion";
  const ordered = sorted.filter((v) => !isConversion(v));
  for (const visit of sorted.filter(isConversion)) {
    const next = visit.date === null ? -1 : ordered.findIndex((v) => v.date !== null && v.date > visit.date!);
    ordered.splice(next === -1 ? ordered.length : next, 0, visit);
  }
  return ordered;
}

export function scidHistory(records: { event: string; data: ScidData }[]): ScidVisit[] {
  const visits = orderVisits(
    records.map(({ event, data }) => ({
      event,
      data,
      date: cleanMedDate(valueOf(data, "interview_date")).date,
      rated: hasRatings(data),
    })),
  ).filter((v) => v.rated || isPlanned(v.event));

  /** Diagnosis → last event at which it was met. */
  const metAt = new Map<string, string>();
  return visits.map(({ event, data, date, rated }) => {
    if (!rated) return { event, date, missing: missingReason(data) ?? "No ratings recorded", outcomes: {} };
    const outcomes: Record<string, VisitOutcome> = {};
    for (const [key, outcome] of Object.entries(evaluateScid(data))) {
      if (outcome.state === "met") metAt.set(key, event);
      outcomes[key] = { ...outcome, metEarlier: outcome.state === "met" ? null : (metAt.get(key) ?? null) };
    }
    return { event, date, missing: null, outcomes };
  });
}
