/**
 * Turns the values of one variable into what a chart on the Explore page shows.
 *
 * `analyse` also returns the bar that each record went into. The list of records
 * behind a bar comes from that same assignment, so it always matches the count.
 */

import {
  checkboxKey,
  checkboxPrefix,
  decodeCheckboxSuffix,
  isChecked,
  isChoiceType,
  MISSING_DATA_CODES,
} from "./choices";
import { type BinUnit, binKey, type DateAxis, type DateBin, dayFromOffset, makeDateBins, readDate } from "./date-bins";
import type { FieldDef } from "./display";
import { type Group, type Grouping, NUMERIC_SENTINELS } from "./explore-groups";
import { isNumeric } from "./format";
import { daysBetween } from "./medications";
import { binIndex, makeBins, type Summary, summarize } from "./stats";

export interface ValueRow {
  subject: string;
  event: string;
  site: string;
  network: string;
  value: unknown;
  /** Group key when coloring by another variable. */
  variable?: string;
}

export type Counts = Record<string, number>;

/** Records that a chart can't place, as bars that can be picked. */
export const MISSING = "missing";
export const NO_CONSENT = "noconsent";
export const UNREADABLE = "unreadable";

export interface CategoryRow {
  code: string;
  label: string;
  counts: Counts;
  /** Value not among the dictionary's choices (e.g. a missing-data code). */
  extra: boolean;
}

interface Base {
  groups: Group[];
  tooMany: boolean;
  /** Records with a value, per group (for checkbox: records with any key). */
  n: Counts;
}

export type Distribution = Base &
  (
    | { kind: "categorical"; categories: CategoryRow[]; multi: boolean }
    | {
        kind: "numeric";
        bins: { key: string; label: string; counts: Counts }[];
        stats: Record<string, Summary | null>;
        /** Values excluded as sentinel codes (NUMERIC_SENTINELS). */
        excluded: Counts;
        /** Values that aren't numbers. */
        unreadable: number;
      }
    | {
        kind: "date";
        axis: DateAxis;
        unit: BinUnit;
        bins: (DateBin & { counts: Counts })[];
        /** Study days per group. Only on the study-day axis. */
        stats: Record<string, Summary | null> | null;
        /** Records in the chart. */
        shown: number;
        /** First and last date in the chart. */
        range: [string, string] | null;
        /** Missing-data codes, as stored. */
        missing: Counts;
        /** Dates of subjects without a consent date (study-day axis only). */
        noConsent: number;
        unreadable: number;
      }
    | { kind: "text"; top: { value: string; counts: Counts }[]; distinct: number }
  );

export interface Assignment {
  group: string;
  /** Keys of the bars the record is counted in. Several for a checkbox, none for free text. */
  bars: string[];
}

export interface AnalyseOptions {
  axis?: DateAxis;
  unit?: string;
  keepSentinels?: boolean;
  /** Subject -> consent date, for the study-day axis. */
  consent?: ReadonlyMap<string, string>;
}

const inc = (c: Counts, k: string) => {
  c[k] = (c[k] ?? 0) + 1;
};

/** Whether a variable holds dates: by its validation, or because its values are (some have none). */
export function isDateVariable(field: Pick<FieldDef, "type" | "validation">, values: unknown[]): boolean {
  if (field.validation?.startsWith("date")) return true;
  if (isChoiceType(field.type) || field.validation) return false;
  return values.length > 0 && values.filter((v) => readDate(v).kind === "date").length / values.length >= 0.8;
}

/** `rows` have a value. Assignments are in the same order. */
export function analyse(
  field: Pick<FieldDef, "name" | "type" | "validation" | "choices">,
  rows: ValueRow[],
  { groups, tooMany, keyOf }: Grouping,
  opts: AnalyseOptions = {},
): { distribution: Distribution; assignments: Assignment[] } {
  const assignments: Assignment[] = rows.map((r) => ({ group: keyOf(r), bars: [] }));
  const n: Counts = {};
  for (const a of assignments) inc(n, a.group);
  const base: Base = { groups, tooMany, n };

  if (isChoiceType(field.type)) {
    const multi = field.type === "checkbox";
    const known = new Set(field.choices.map((c) => checkboxKey(field.name, c.code)));
    const prefix = checkboxPrefix(field.name);
    const cats = new Map<string, CategoryRow>(
      field.choices.map((c) => [c.code, { code: c.code, label: c.label, counts: {}, extra: false }]),
    );
    rows.forEach((r, i) => {
      const { group, bars } = assignments[i];
      if (multi) {
        const options = (r.value ?? {}) as Record<string, unknown>;
        for (const c of field.choices) if (isChecked(options[checkboxKey(field.name, c.code)])) bars.push(c.code);
        for (const [k, v] of Object.entries(options))
          if (!known.has(k) && isChecked(v)) bars.push(decodeCheckboxSuffix(k.slice(prefix.length)));
      } else {
        bars.push(String(r.value));
      }
      for (const code of bars) {
        if (!cats.has(code)) {
          const label = MISSING_DATA_CODES.has(code) ? `${code} (missing-data code)` : `${code} (not in dictionary)`;
          cats.set(code, { code, label, counts: {}, extra: true });
        }
        inc(cats.get(code)!.counts, group);
      }
    });
    return { distribution: { ...base, kind: "categorical", categories: [...cats.values()], multi }, assignments };
  }

  if (isDateVariable(field, rows.map((r) => r.value))) {
    const axis = opts.axis ?? "calendar";
    const missing: Counts = {};
    let unreadable = 0;
    let noConsent = 0;
    const dated: { i: number; date: string; consent?: string }[] = [];
    rows.forEach((r, i) => {
      const v = readDate(r.value);
      const consent = opts.consent?.get(r.subject);
      if (v.kind === "missing") {
        inc(missing, v.code);
        assignments[i].bars.push(MISSING);
      } else if (v.kind === "unreadable") {
        unreadable++;
        assignments[i].bars.push(UNREADABLE);
      } else if (axis === "day" && !consent) {
        noConsent++;
        assignments[i].bars.push(NO_CONSENT);
      } else {
        dated.push({ i, date: v.date, consent });
      }
    });

    const offsets = axis === "day" ? dated.map((d) => daysBetween(d.consent!, d.date)) : null;
    const { unit, bins } = makeDateBins(offsets ?? dated.map((d) => d.date), axis, opts.unit);
    const counted = bins.map((b) => ({ ...b, counts: {} as Counts }));
    const byKey = new Map(counted.map((b) => [b.key, b]));
    const days = new Map<string, number[]>();
    let range: [string, string] | null = null;
    dated.forEach(({ i, date, consent }, j) => {
      const { group, bars } = assignments[i];
      const key = binKey(date, unit, consent);
      bars.push(key);
      inc(byKey.get(key)!.counts, group);
      if (offsets) {
        if (!days.has(group)) days.set(group, []);
        days.get(group)!.push(dayFromOffset(offsets[j]));
      }
      range = range ? [date < range[0] ? date : range[0], date > range[1] ? date : range[1]] : [date, date];
    });
    const stats = offsets ? Object.fromEntries(groups.map((g) => [g.key, summarize(days.get(g.key) ?? [])])) : null;
    return {
      distribution: {
        ...base, kind: "date", axis, unit, bins: counted, stats, shown: dated.length, range, missing, noConsent, unreadable,
      },
      assignments,
    };
  }

  // Numeric when most values are numbers.
  if (rows.length > 0 && rows.filter((r) => isNumeric(r.value)).length / rows.length >= 0.8) {
    const excluded: Counts = {};
    const byGroup = new Map<string, number[]>();
    const used: { i: number; v: number }[] = [];
    let unreadable = 0;
    rows.forEach((r, i) => {
      const { group, bars } = assignments[i];
      if (!isNumeric(r.value)) {
        unreadable++;
        bars.push(UNREADABLE);
      } else if (!opts.keepSentinels && NUMERIC_SENTINELS.has(r.value)) {
        inc(excluded, group);
        bars.push(MISSING);
      } else {
        used.push({ i, v: r.value });
        if (!byGroup.has(group)) byGroup.set(group, []);
        byGroup.get(group)!.push(r.value);
      }
    });
    const edges = makeBins(used.map((u) => u.v));
    const bins = edges.map((b) => ({ key: String(b.x0), label: b.label, counts: {} as Counts }));
    for (const { i, v } of used) {
      const bin = bins[binIndex(edges, v)];
      inc(bin.counts, assignments[i].group);
      assignments[i].bars.push(bin.key);
    }
    const stats = Object.fromEntries(groups.map((g) => [g.key, summarize(byGroup.get(g.key) ?? [])]));
    return { distribution: { ...base, kind: "numeric", bins, stats, excluded, unreadable }, assignments };
  }

  // Free text: most common values.
  const byValue = new Map<string, Counts>();
  rows.forEach((r, i) => {
    const v = String(r.value);
    if (!byValue.has(v)) byValue.set(v, {});
    inc(byValue.get(v)!, assignments[i].group);
  });
  const top = [...byValue.entries()]
    .map(([value, counts]) => ({ value, counts }))
    .sort((a, b) => total(b.counts) - total(a.counts))
    .slice(0, 25);
  return { distribution: { ...base, kind: "text", top, distinct: byValue.size }, assignments };
}

export const total = (c: Counts) => Object.values(c).reduce((a, b) => a + b, 0);

/** Name of a picked bar; null if the chart has no such bar (an old link, or other filters). */
export function barLabel(d: Distribution, key: string): string | null {
  if (key === MISSING) return "Missing-data codes";
  if (key === NO_CONSENT) return "No consent date";
  if (key === UNREADABLE) return d.kind === "date" ? "Not a valid date" : "Not a number";
  if (d.kind === "categorical") return d.categories.find((c) => c.code === key)?.label ?? null;
  if (d.kind === "text") return null;
  return d.bins.find((b) => b.key === key)?.label ?? null;
}
