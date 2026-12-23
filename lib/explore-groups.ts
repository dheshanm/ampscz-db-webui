/** How Explore charts split records into colored groups. */

import { type Choice, choiceLabel, isMissingCode } from "./choices";
import { parseEvent, TIMEPOINTS, timepointLabel } from "./events";
import { fmtNum, isNumeric } from "./format";
import { quantiles } from "./stats";

export const SPLITS = ["none", "cohort", "network", "site", "event", "variable"] as const;
export type Split = (typeof SPLITS)[number];

/** More groups than this can't be told apart by color: charts switch to a grid or table. */
export const MAX_COLORS = 8;

/**
 * Numeric values treated as "not a measurement" by default: REDCap missing-data
 * codes (-3, -9) plus sentinels seen in the data (-99; 999 = calc field could
 * not be computed, e.g. 925 BPRS totals). Excluded counts are always reported,
 * and users can opt back in.
 */
export const NUMERIC_SENTINELS = new Set([-3, -9, -99, 999]);

export interface Group {
  key: string;
  label: string;
  /** CSS color. */
  color: string;
}

export interface GroupRow {
  event: string;
  site: string;
  network: string;
  /** Group by another variable (see `variableGroups`). */
  variable?: string;
}

const NOMINAL = Array.from({ length: MAX_COLORS }, (_, i) => `var(--viz-${i + 1})`);
/** Light to dark (dark to light in the dark theme), for groups with an order. */
const ORDINAL = Array.from({ length: MAX_COLORS }, (_, i) => `var(--viz-ord-${i + 1})`);
const NEUTRAL = "var(--viz-other)";
const ABSENT = "var(--viz-context)";

/** `n` steps spread over the whole ramp, so that few groups differ as much as possible. */
function ordinalColor(i: number, n: number): string {
  return ORDINAL[n <= 1 ? 4 : Math.round((i * (MAX_COLORS - 1)) / (n - 1))];
}

export const NOT_RECORDED = "__none";
const OTHER = "__other";
const OTHER_VISITS = "other_visits";
const UNKNOWN = "Unknown";

/** Visits with a place in the study's schedule. The rest (conversion, floating forms) can happen at any time. */
const isScheduled = (timepoint: string) => timepoint === "screening" || timepoint === "baseline" || /^month_\d+$/.test(timepoint);

function rawKey(row: GroupRow, split: Split): string {
  switch (split) {
    case "cohort":
      return parseEvent(row.event).cohort ?? UNKNOWN;
    case "network":
      return row.network || UNKNOWN;
    case "site":
      return row.site || UNKNOWN;
    case "event":
      return parseEvent(row.event).timepoint;
    case "variable":
      return row.variable ?? NOT_RECORDED;
    default:
      return "All";
  }
}

const rank = (tp: string) => {
  const i = (TIMEPOINTS as readonly string[]).indexOf(tp);
  return i === -1 ? TIMEPOINTS.length : i;
};

/** The groups another variable defines, in order, e.g. its choices or ranges of its values. */
export interface VariableGroups {
  groups: { key: string; label: string }[];
  /** Ranges of numbers have an order; choices are treated as if they don't. */
  ordered: boolean;
}

export interface Grouping {
  groups: Group[];
  /** More groups than colors: show them in a grid or table. */
  tooMany: boolean;
  keyOf: (row: GroupRow) => string;
}

/**
 * Groups for the `shown` rows. Colors come from `all` rows of the variable, so
 * a filter doesn't repaint the groups that remain.
 */
export function makeGrouping(
  split: Split,
  all: readonly GroupRow[],
  shown: readonly GroupRow[],
  variable?: VariableGroups,
): Grouping {
  const keysIn = (rows: readonly GroupRow[]) => new Set(rows.map((r) => rawKey(r, split)));
  const present = keysIn(shown);
  if (split === "none") {
    return { groups: present.size ? [{ key: "All", label: "All", color: NOMINAL[0] }] : [], tooMany: false, keyOf: () => "All" };
  }

  if (split === "event") {
    const sorted = (keys: Iterable<string>) => [...keys].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    const scheduled = sorted(present).filter(isScheduled);
    const others = sorted(present).filter((k) => !isScheduled(k));
    const everywhere = sorted(keysIn(all)).filter(isScheduled);
    const scale = everywhere.length <= MAX_COLORS ? everywhere : scheduled;
    const tooMany = scheduled.length > MAX_COLORS;
    const groups: Group[] = scheduled.map((k) => ({
      key: k,
      label: timepointLabel(k),
      color: ordinalColor(Math.min(scale.indexOf(k), MAX_COLORS - 1), Math.min(scale.length, MAX_COLORS)),
    }));
    // Unscheduled visits share one neutral color, so they have to be one group. A grid has no colors to share.
    const folded = new Set(others.length > 1 && !tooMany ? others : []);
    if (folded.size) {
      const names = others.map((k) => timepointLabel(k).toLowerCase()).join(", ");
      groups.push({ key: OTHER_VISITS, label: `Other visits (${names})`, color: NEUTRAL });
    } else {
      groups.push(...others.map((k) => ({ key: k, label: timepointLabel(k), color: NEUTRAL })));
    }
    return {
      groups,
      tooMany,
      keyOf: (r) => {
        const k = rawKey(r, split);
        return folded.has(k) ? OTHER_VISITS : k;
      },
    };
  }

  if (split === "variable") {
    const defined = variable?.groups ?? [];
    let kept = defined;
    if (defined.length > MAX_COLORS) {
      const counts = new Map<string, number>();
      for (const r of all) counts.set(rawKey(r, split), (counts.get(rawKey(r, split)) ?? 0) + 1);
      const largest = new Set(
        [...defined].sort((a, b) => (counts.get(b.key) ?? 0) - (counts.get(a.key) ?? 0)).slice(0, MAX_COLORS - 1).map((g) => g.key),
      );
      kept = defined.filter((g) => largest.has(g.key));
    }
    const known = new Set(kept.map((g) => g.key));
    const keyOf = (r: GroupRow) => {
      const k = rawKey(r, split);
      return known.has(k) || k === NOT_RECORDED ? k : OTHER;
    };
    const used = new Set(shown.map(keyOf));
    const groups: Group[] = kept.map((g, i) => ({
      ...g,
      color: variable?.ordered ? ordinalColor(i, kept.length) : NOMINAL[i],
    }));
    groups.push({ key: OTHER, label: "Other answers", color: NEUTRAL });
    groups.push({ key: NOT_RECORDED, label: "Not recorded", color: ABSENT });
    return { groups: groups.filter((g) => used.has(g.key)), tooMany: false, keyOf };
  }

  const universe = [...keysIn(all)].sort();
  const shownKeys = universe.filter((k) => present.has(k));
  const scale = universe.length <= MAX_COLORS ? universe : shownKeys;
  return {
    groups: shownKeys.map((k) => ({ key: k, label: k, color: NOMINAL[scale.indexOf(k)] ?? NEUTRAL })),
    tooMany: shownKeys.length > MAX_COLORS,
    keyOf: (r) => rawKey(r, split),
  };
}

export interface RecordValue {
  subject: string;
  event: string;
  value: unknown;
}

/**
 * Looks up another variable for a record: its value at the same visit, or else
 * the subject's value if it was recorded at only one visit (sex assigned at
 * birth is asked once). A subject with several values has no single answer for
 * a visit without one: undefined.
 */
export function makeVariableLookup(rows: RecordValue[]): (subject: string, event: string) => unknown {
  const byVisit = new Map<string, unknown>();
  const bySubject = new Map<string, unknown[]>();
  for (const r of rows) {
    byVisit.set(`${r.subject}|${r.event}`, r.value);
    const values = bySubject.get(r.subject);
    if (values) values.push(r.value);
    else bySubject.set(r.subject, [r.value]);
  }
  return (subject, event) => {
    const key = `${subject}|${event}`;
    if (byVisit.has(key)) return byVisit.get(key);
    const values = bySubject.get(subject);
    return values?.length === 1 ? values[0] : undefined;
  };
}

/** Group definitions for coloring by a single-choice variable. */
export function choiceGroups(values: unknown[], choices: Choice[]): VariableGroups & { keyOf: (v: unknown) => string } {
  const keyOf = (v: unknown) => {
    if (v === undefined || v === null || v === "") return NOT_RECORDED;
    const code = String(v);
    // Some forms offer a missing-data code as an answer: then it is one.
    return isMissingCode(v) && choiceLabel(choices, code) === undefined ? NOT_RECORDED : code;
  };
  const extra = [...new Set(values.map(keyOf))].filter((k) => k !== NOT_RECORDED && choiceLabel(choices, k) === undefined).sort();
  return {
    groups: [
      ...choices.map((c) => ({ key: c.code, label: c.label })),
      ...extra.map((code) => ({ key: code, label: `${code} (not in dictionary)` })),
    ],
    ordered: false,
    keyOf,
  };
}

/** Group definitions for coloring by a number: four ranges with about as many records each. */
export function rangeGroups(values: unknown[]): VariableGroups & { keyOf: (v: unknown) => string } {
  const usable = (v: unknown): v is number => isNumeric(v) && !NUMERIC_SENTINELS.has(v);
  const numbers = values.filter(usable);
  if (numbers.length === 0) return { groups: [], ordered: true, keyOf: () => NOT_RECORDED };
  const max = numbers.reduce((a, b) => Math.max(a, b));
  // Upper bounds, inclusive. Repeated ones (many equal values) and an empty last range are dropped.
  const cuts = [...new Set(quantiles(numbers, [0.25, 0.5, 0.75]))].filter((c) => c < max);
  const groups = [
    ...cuts.map((c, i) => ({
      key: `r${i}`,
      label: i === 0 ? `${fmtNum(c)} or less` : `Over ${fmtNum(cuts[i - 1])}, up to ${fmtNum(c)}`,
    })),
    { key: `r${cuts.length}`, label: cuts.length ? `Over ${fmtNum(cuts[cuts.length - 1])}` : fmtNum(max) },
  ];
  return {
    groups,
    ordered: true,
    keyOf: (v) => {
      if (!usable(v)) return NOT_RECORDED;
      const i = cuts.findIndex((c) => v <= c);
      return `r${i === -1 ? cuts.length : i}`;
    },
  };
}
