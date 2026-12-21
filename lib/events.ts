/**
 * REDCap event helpers.
 *
 * Event names look like `<timepoint>_arm_<n>`, e.g. `baseline_arm_1`.
 * arm_1 = CHR, arm_2 = HC (same rule as ampscz-formsdb import_rpms_csvs.py).
 */

export type Cohort = "CHR" | "HC";

export const TIMEPOINTS = [
  "screening",
  "baseline",
  "month_1",
  "month_2",
  "month_3",
  "month_4",
  "month_5",
  "month_6",
  "month_7",
  "month_8",
  "month_9",
  "month_10",
  "month_11",
  "month_12",
  "month_18",
  "month_24",
  "conversion",
  "floating_forms",
  "other_study",
] as const;

const ARM_COHORT: Record<number, Cohort> = { 1: "CHR", 2: "HC" };

export interface ParsedEvent {
  timepoint: string;
  arm: number | null;
  cohort: Cohort | null;
}

export function parseEvent(event: string): ParsedEvent {
  const m = /^(.*)_arm_(\d+)$/.exec(event);
  if (!m) return { timepoint: event, arm: null, cohort: null };
  const arm = Number(m[2]);
  return { timepoint: m[1], arm, cohort: ARM_COHORT[arm] ?? null };
}

/** Rank used for sorting: canonical timepoint order, then arm. Unknown timepoints sort last. */
export function eventRank(event: string): number {
  const { timepoint, arm } = parseEvent(event);
  const idx = (TIMEPOINTS as readonly string[]).indexOf(timepoint);
  return (idx === -1 ? TIMEPOINTS.length : idx) * 100 + (arm ?? 99);
}

export function compareEvents(a: string, b: string): number {
  return eventRank(a) - eventRank(b) || a.localeCompare(b);
}

export function sortEvents(events: Iterable<string>): string[] {
  return [...new Set(events)].sort(compareEvents);
}

export function timepointLabel(timepoint: string): string {
  const month = /^month_(\d+)$/.exec(timepoint);
  if (month) return `Month ${month[1]}`;
  const s = timepoint.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "baseline_arm_1" -> "Baseline" (cohort shown separately). */
export function eventLabel(event: string): string {
  return timepointLabel(parseEvent(event).timepoint);
}

/** Short label for dense grids: "Scr", "BL", "M1", … */
export function eventShortLabel(event: string): string {
  const { timepoint } = parseEvent(event);
  const month = /^month_(\d+)$/.exec(timepoint);
  if (month) return `M${month[1]}`;
  const short: Record<string, string> = {
    screening: "Scr",
    baseline: "BL",
    conversion: "Conv",
    floating_forms: "Float",
    other_study: "Other",
  };
  return short[timepoint] ?? timepoint;
}

/** Most common cohort across a subject's events (subjects normally have one arm). */
export function cohortFromEvents(events: Iterable<string>): Cohort | null {
  const counts = new Map<Cohort, number>();
  for (const e of events) {
    const c = parseEvent(e).cohort;
    if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  let best: Cohort | null = null;
  for (const [c, n] of counts) if (!best || n > counts.get(best)!) best = c;
  return best;
}
