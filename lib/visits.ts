/** Putting a subject's visits in order (pure). */

import { compareEvents, parseEvent } from "./events";

/**
 * In the order of the schedule, with a conversion visit where its date puts it: most have a planned interview after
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
