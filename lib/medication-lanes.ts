/**
 * Layout of the medication timeline: one lane per drug (pure; no DB, no clock reads).
 */
import { isInconclusive } from "./medication-exposure";
import {
  cleanNumber,
  compareByStart,
  type DoseFields,
  effectiveDailyDose,
  isIntermittent,
  positionPct,
  type TimelineRow,
  type Window,
} from "./medications";

/* ------------------------------------------------------------------ lanes */

export interface Lane {
  key: string;
  /** At least one, in start order. */
  rows: TimelineRow[];
}

/** Codes that stand for several drugs, so two records may not be the same one. Special codes (SPECIAL CODE) are too. */
const CATCH_ALL_IDS = new Set([
  // "… BUT NAME UNKNOWN": antipsychotic, antidepressant, mood stabilizer, psychostimulant, antibiotic, benzodiazepine
  333, 444, 555, 666, 733, 757,
  // Groups: birth control, corticosteroids, antihistamines, opioids, minerals, puberty blockers, other hormones
  48, 524, 525, 529, 718, 732, 753,
]);
export const isOneDrug = (r: TimelineRow) => r.family.key !== "unknown" && !CATCH_ALL_IDS.has(r.med.medId);

/**
 * Records of one drug (med_id, as for the dose measures) share a lane, so that a
 * dose change reads as one. `rows` must be in timeline order.
 */
export function toLanes(rows: TimelineRow[]): Lane[] {
  const lanes = new Map<string, Lane>();
  for (const r of rows) {
    const key = isOneDrug(r) ? `drug:${r.med.medId}` : r.key;
    const lane = lanes.get(key);
    if (lane) lane.rows.push(r);
    else lanes.set(key, { key, rows: [r] });
  }
  return [...lanes.values()];
}

export interface LaneSection {
  key: TimelineRow["group"] | "all" | "selected";
  lanes: Lane[];
  /** Number of records. */
  entries: number;
}

/**
 * Sections of the timeline that have records: current and past, or a single one
 * in start order when `merged`, so that a drug taken before and during the study
 * is one lane.
 *
 * Records of the `selected` classes (ClassFamily keys) come before these, in a section
 * of their own, which is always merged and in start order.
 */
export function toSections(rows: TimelineRow[], merged: boolean, selected: string[] = []): LaneSection[] {
  const section = (key: LaneSection["key"], own: TimelineRow[]) => ({ key, lanes: toLanes(own), entries: own.length });
  const byStart = [...rows].sort(compareByStart);
  const isSelected = (r: TimelineRow) => selected.includes(r.family.key);
  const isRest = (r: TimelineRow) => !isSelected(r);
  const rest = merged
    ? [section("all", byStart.filter(isRest))]
    : (["current", "past"] as const).map((g) =>
        section(
          g,
          rows.filter((r) => r.group === g && isRest(r)),
        ),
      );
  return [section("selected", byStart.filter(isSelected)), ...rest].filter((s) => s.entries > 0);
}

/** Lanes in the chosen `order` (their keys). Those it doesn't have come after them, as they were. */
export function orderLanes(lanes: Lane[], order: string[]): Lane[] {
  const place = (l: Lane) => (order.includes(l.key) ? order.indexOf(l.key) : order.length);
  return [...lanes].sort((a, b) => place(a) - place(b));
}

/**
 * The chosen order after the lanes that are shown were put in the order `shown`. They
 * share out the places they had, so that a lane that isn't shown now keeps its own.
 */
export function mergeOrder(order: string[], shown: string[]): string[] {
  const next = [...shown];
  const kept = order.map((key) => (shown.includes(key) ? next.shift()! : key));
  return [...kept, ...next];
}

/* ------------------------------------------------------------------ segments */

/** Width (in % of the track) of the fade used for an unknown start or end. */
const FADE_PCT = 4;
/** Narrowest bar, in % of the track. */
const MIN_WIDTH_PCT = 0.6;

export interface Extent {
  /** Drawn part of the bar, in % of the track. */
  left: number;
  right: number;
  /** The window cuts the bar off on this side. */
  clippedLeft: boolean;
  clippedRight: boolean;
  /** Entirely before or after the window: there is no bar. */
  outside: "before" | "after" | null;
}

/** Where a record is drawn. It must have a start or an end date. */
export function rowExtent(r: TimelineRow, w: Window): Extent {
  const s = r.start.date;
  const e = r.end.date;
  // Raw positions (may fall outside 0–100 when clipped by the window).
  let left: number;
  let right: number;
  if (s && e) {
    left = positionPct(s < e ? s : e, w);
    right = positionPct(s < e ? e : s, w);
  } else if (s) {
    left = positionPct(s, w);
    // The measures treat a 777 / 888 record without an end as covering every later day: so does its bar.
    right = isInconclusive(r.med) ? Math.max(100, left + FADE_PCT) : left + FADE_PCT;
  } else {
    right = positionPct(e!, w);
    left = r.fromStart ? Math.min(right, 0) - 1 : right - FADE_PCT;
  }
  const drawnLeft = Math.max(0, left);
  return {
    left: drawnLeft,
    right: drawnLeft + Math.max(MIN_WIDTH_PCT, Math.min(100, right) - drawnLeft),
    clippedLeft: left < 0,
    clippedRight: right > 100,
    outside: right < 0 ? "before" : left > 100 ? "after" : null,
  };
}

/** Identifies a dose. With intermittent use the frequency is part of it. */
export const doseKey = (med: DoseFields) =>
  `${cleanNumber(med.dosage) ?? "?"} mg${isIntermittent(med) ? ` × ${cleanNumber(med.frequencyPerMonth) ?? "?"}/mo` : ""}`;

/** The different doses (doseKey) of a lane, highest per day first, unknown last. */
export function doseLevels(rows: TimelineRow[]): string[] {
  const perDay = new Map(rows.map((r) => [doseKey(r.med), effectiveDailyDose(r.med).mg ?? -1]));
  return [...perDay].sort((a, b) => b[1] - a[1]).map(([key]) => key);
}

export interface Box {
  left: number;
  right: number;
  level: string;
}

/**
 * Line (0 = top) of each box within its lane. A line only holds boxes of one
 * level, so a change of dose is always a change of line: up for an increase, as
 * `levels` are in line order. Overlapping boxes of one level get further lines.
 */
export function packLines(boxes: Box[], levels: string[]): number[] {
  const lines: number[] = new Array(boxes.length).fill(0);
  let first = 0;
  for (const level of levels) {
    /** Right end of each line of this level so far. */
    const ends: number[] = [];
    const order = boxes.flatMap((b, i) => (b.level === level ? [i] : [])).sort((a, b) => boxes[a].left - boxes[b].left || a - b);
    for (const i of order) {
      // Tolerance for rounding: the positions are percentages.
      const free = ends.findIndex((end) => end <= boxes[i].left + 1e-6);
      const line = free === -1 ? ends.length : free;
      ends[line] = boxes[i].right;
      lines[i] = first + line;
    }
    first += ends.length;
  }
  return lines;
}

/** Smallest size of a target for the pointer, in px. */
const HIT_PX = 24;

/**
 * By how much (in px) the hit area of box `i` has to extend beyond it on each side to be HIT_PX
 * wide. It stays in the track, and takes at most half of the gap to the next box on its line, so
 * that it covers neither that box nor its hit area.
 */
export function hitPadding(boxes: Omit<Box, "level">[], lines: number[], i: number, trackPx: number) {
  const px = (pct: number) => (pct / 100) * trackPx;
  const { left, right } = boxes[i];
  const missing = Math.max(0, HIT_PX - px(right - left));
  const others = boxes.filter((_, k) => k !== i && lines[k] === lines[i]);
  const before = others.filter((b) => b.left < left).map((b) => px(left - b.right) / 2);
  const after = others.filter((b) => b.left >= left).map((b) => px(b.left - right) / 2);
  const freeLeft = Math.max(0, Math.min(px(left), ...before));
  const freeRight = Math.max(0, Math.min(px(100 - right), ...after));
  // Even on both sides, unless one has no room for its half.
  const padLeft = Math.min(freeLeft, Math.max(missing / 2, missing - freeRight));
  return { left: padLeft, right: Math.min(freeRight, missing - padLeft) };
}

/* ------------------------------------------------------------------ compliance */

/** Lowest and highest known compliance (%). null = none known. */
export function complianceRange(rows: TimelineRow[]): { min: number; max: number } | null {
  const known = rows.map((r) => cleanNumber(r.med.compliance)).filter((c) => c !== null);
  return known.length > 0 ? { min: Math.min(...known), max: Math.max(...known) } : null;
}
