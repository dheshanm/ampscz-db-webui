import "server-only";

import { sql } from "kysely";
import { cacheLife } from "next/cache";
import {
  checkboxKey,
  checkboxPrefix,
  decodeCheckboxSuffix,
  isChecked,
  isChoiceType,
  MISSING_DATA_CODES,
} from "../choices";
import { db } from "../db";
import { getField } from "../dictionary";
import { compareEvents, parseEvent, TIMEPOINTS, timepointLabel } from "../events";
import { isNumeric } from "../format";
import { binIndex, hash, makeBins, median, type Summary, summarize } from "../stats";

export const SPLITS = ["none", "cohort", "network", "site", "event"] as const;
export type Split = (typeof SPLITS)[number];

export interface ExploreFilter {
  field: string;
  event?: string;
  cohort?: string;
  network?: string;
  site?: string;
  split?: Split;
  /** Keep numeric sentinel codes (see NUMERIC_SENTINELS) in numeric charts. */
  keepSentinels?: boolean;
}

/**
 * Numeric values treated as "not a measurement" in numeric charts by default:
 * REDCap missing-data codes (-3, -9) plus sentinels seen in the data
 * (-99; 999 = calc field could not be computed, e.g. 925 BPRS totals).
 * Excluded counts are always reported, and users can opt back in.
 */
export const NUMERIC_SENTINELS = new Set([-3, -9, -99, 999]);

interface ValueRow {
  subject: string;
  event: string;
  site: string;
  network: string;
  value: unknown;
}

/** Fetch one variable's values across subjects. Field names are always bound parameters. */
async function fetchValues(
  field: string,
  form: string,
  checkbox: boolean,
  f: Omit<ExploreFilter, "field" | "split">,
): Promise<ValueRow[]> {
  const prefix = checkboxPrefix(field);
  const valueExpr = checkbox
    ? sql<unknown>`(select jsonb_object_agg(key, value) from jsonb_each(f.form_data)
                    where left(key, ${prefix.length}) = ${prefix})`
    : sql<unknown>`f.form_data -> ${field}`;

  let q = db
    .selectFrom("forms.forms as f")
    .innerJoin("subjects as s", "s.id", "f.subject_id")
    .innerJoin("site as si", "si.id", "s.site_id")
    .select([
      "f.subject_id as subject",
      "f.event_name as event",
      "s.site_id as site",
      "si.network_id as network",
      valueExpr.as("value"),
    ])
    .where("f.form_name", "=", form);

  if (f.event) q = q.where("f.event_name", "=", f.event);
  if (f.cohort === "CHR") q = q.where("f.event_name", "like", "%\\_arm\\_1");
  if (f.cohort === "HC") q = q.where("f.event_name", "like", "%\\_arm\\_2");
  if (f.network) q = q.where("si.network_id", "=", f.network);
  if (f.site) q = q.where("s.site_id", "=", f.site);

  const rows = await q.execute();
  return rows
    .filter((r) => r.value !== null && r.value !== undefined && r.value !== "")
    .map((r) => ({
      subject: r.subject,
      event: r.event,
      site: r.site ?? "",
      network: r.network ?? "",
      value: r.value,
    }));
}

function groupOf(row: ValueRow, split: Split): string {
  switch (split) {
    case "cohort":
      return parseEvent(row.event).cohort ?? "Unknown";
    case "network":
      return row.network || "Unknown";
    case "site":
      return row.site || "Unknown";
    case "event":
      return row.event;
    default:
      return "All";
  }
}

function sortGroups(groups: Iterable<string>, split: Split): string[] {
  const arr = [...new Set(groups)];
  return split === "event" ? arr.sort(compareEvents) : arr.sort();
}

type Counts = Record<string, number>;

export interface CategoryRow {
  code: string;
  label: string;
  counts: Counts;
  /** Value not among the dictionary's choices (e.g. a missing-data code). */
  extra: boolean;
}

export type Distribution =
  | {
      kind: "categorical";
      groups: string[];
      categories: CategoryRow[];
      /** Records with a value, per group (for checkbox: records with any key). */
      n: Counts;
      multi: boolean;
    }
  | {
      kind: "numeric";
      groups: string[];
      bins: { label: string; x0: number; x1: number; counts: Counts }[];
      stats: Record<string, Summary | null>;
      n: Counts;
      /** Values excluded as sentinel codes (NUMERIC_SENTINELS). */
      excluded: Counts;
    }
  | {
      kind: "text";
      groups: string[];
      top: { value: string; counts: Counts }[];
      n: Counts;
      distinct: number;
    };

export interface DistributionResult {
  field: { name: string; form: string; type: string; label: string };
  distribution: Distribution;
}

const inc = (c: Counts, k: string, by = 1) => {
  c[k] = (c[k] ?? 0) + by;
};

export async function getDistribution(filter: ExploreFilter): Promise<DistributionResult | null> {
  "use cache";
  cacheLife("hours");

  const field = await getField(filter.field);
  if (!field) return null;
  const split = filter.split ?? "none";
  const checkbox = field.type === "checkbox";
  const rows = await fetchValues(field.name, field.form, checkbox, filter);
  const groups = sortGroups(
    rows.map((r) => groupOf(r, split)),
    split,
  );
  const n: Counts = {};
  for (const r of rows) inc(n, groupOf(r, split));
  const meta = { name: field.name, form: field.form, type: field.type, label: field.label };

  // Categorical: choice-type fields.
  if (isChoiceType(field.type)) {
    const cats = new Map<string, CategoryRow>(
      field.choices.map((c) => [c.code, { code: c.code, label: c.label, counts: {}, extra: false }]),
    );
    const known = new Set(field.choices.map((c) => checkboxKey(field.name, c.code)));
    const prefix = checkboxPrefix(field.name);
    const bump = (code: string, g: string) => {
      if (!cats.has(code)) {
        const label = MISSING_DATA_CODES.has(code) ? `${code} (missing-data code)` : `${code} (not in dictionary)`;
        cats.set(code, { code, label, counts: {}, extra: true });
      }
      inc(cats.get(code)!.counts, g);
    };
    for (const r of rows) {
      const g = groupOf(r, split);
      if (checkbox) {
        const obj = (r.value ?? {}) as Record<string, unknown>;
        for (const c of field.choices) if (isChecked(obj[checkboxKey(field.name, c.code)])) bump(c.code, g);
        for (const [k, v] of Object.entries(obj))
          if (!known.has(k) && isChecked(v)) bump(decodeCheckboxSuffix(k.slice(prefix.length)), g);
      } else {
        bump(String(r.value), g);
      }
    }
    const categories = [...cats.values()].filter((c) => !c.extra || Object.keys(c.counts).length > 0);
    return { field: meta, distribution: { kind: "categorical", groups, categories, n, multi: checkbox } };
  }

  // Numeric when most values are numbers.
  const numericCount = rows.filter((r) => isNumeric(r.value)).length;
  if (rows.length > 0 && numericCount / rows.length >= 0.8) {
    const excluded: Counts = {};
    const byGroup = new Map<string, number[]>();
    for (const r of rows) {
      if (!isNumeric(r.value)) continue;
      const g = groupOf(r, split);
      if (!filter.keepSentinels && NUMERIC_SENTINELS.has(r.value)) {
        inc(excluded, g);
        continue;
      }
      if (!byGroup.has(g)) byGroup.set(g, []);
      byGroup.get(g)!.push(r.value);
    }
    const all = [...byGroup.values()].flat();
    const bins = makeBins(all).map((b) => ({ ...b, counts: {} as Counts }));
    for (const [g, vals] of byGroup)
      for (const v of vals) {
        const i = binIndex(bins, v);
        if (i >= 0) inc(bins[i].counts, g);
      }
    const stats: Record<string, Summary | null> = {};
    for (const g of groups) stats[g] = summarize(byGroup.get(g) ?? []);
    return { field: meta, distribution: { kind: "numeric", groups, bins, stats, n, excluded } };
  }

  // Free text / dates: top values.
  const byValue = new Map<string, Counts>();
  for (const r of rows) {
    const v = String(r.value);
    if (!byValue.has(v)) byValue.set(v, {});
    inc(byValue.get(v)!, groupOf(r, split));
  }
  const total = (c: Counts) => Object.values(c).reduce((a, b) => a + b, 0);
  const top = [...byValue.entries()]
    .sort((a, b) => total(b[1]) - total(a[1]))
    .slice(0, 25)
    .map(([value, counts]) => ({ value, counts }));
  return { field: meta, distribution: { kind: "text", groups, top, n, distinct: byValue.size } };
}

export interface TrajectoryResult {
  field: { name: string; form: string; type: string; label: string };
  timepoints: { key: string; label: string }[];
  /** Sampled per-subject series aligned to `timepoints`. */
  series: { subject: string; cohort: string; values: (number | null)[] }[];
  /** Median per timepoint per group, over all subjects (not just the sample). */
  medians: { group: string; values: (number | null)[]; n: number[] }[];
  nSubjects: number;
  highlight: string | null;
  /** Values dropped as sentinel codes. */
  excluded: number;
}

const MAX_LINES = 150;

export async function getTrajectory(
  filter: Omit<ExploreFilter, "event" | "split"> & { highlight?: string; byCohort?: boolean },
): Promise<TrajectoryResult | null> {
  "use cache";
  cacheLife("hours");

  const field = await getField(filter.field);
  if (!field || field.type === "checkbox") return null;
  const rows = await fetchValues(field.name, field.form, false, filter);

  // Align on timepoint (not event) so CHR and HC share an x-axis.
  let excluded = 0;
  const present = new Set<string>();
  const bySubject = new Map<string, { cohort: string; byTp: Map<string, number> }>();
  for (const r of rows) {
    const v = typeof r.value === "string" ? Number(r.value) : r.value;
    if (!isNumeric(v)) continue;
    if (!filter.keepSentinels && NUMERIC_SENTINELS.has(v)) {
      excluded++;
      continue;
    }
    const { timepoint, cohort } = parseEvent(r.event);
    present.add(timepoint);
    if (!bySubject.has(r.subject)) bySubject.set(r.subject, { cohort: cohort ?? "Unknown", byTp: new Map() });
    bySubject.get(r.subject)!.byTp.set(timepoint, v);
  }

  const tps = [...present].sort(
    (a, b) => (TIMEPOINTS as readonly string[]).indexOf(a) - (TIMEPOINTS as readonly string[]).indexOf(b),
  );
  const toSeries = (subject: string) => {
    const s = bySubject.get(subject)!;
    return { subject, cohort: s.cohort, values: tps.map((tp) => s.byTp.get(tp) ?? null) };
  };

  // Stable sample: subjects with ≥2 points, ordered by hash.
  const eligible = [...bySubject.entries()].filter(([, s]) => s.byTp.size >= 2).map(([id]) => id);
  const sample = eligible.sort((a, b) => hash(a) - hash(b)).slice(0, MAX_LINES);
  const highlight = filter.highlight && bySubject.has(filter.highlight) ? filter.highlight : null;
  if (highlight && !sample.includes(highlight)) sample.push(highlight);

  const groupNames = filter.byCohort
    ? [...new Set([...bySubject.values()].map((s) => s.cohort))].sort()
    : ["All"];
  const medians = groupNames.map((group) => {
    const subjects = [...bySubject.values()].filter((s) => group === "All" || s.cohort === group);
    const perTp = tps.map((tp) => subjects.map((s) => s.byTp.get(tp)).filter(isNumeric));
    return {
      group,
      values: perTp.map((v) => (v.length ? median(v) : null)),
      n: perTp.map((v) => v.length),
    };
  });

  return {
    field: { name: field.name, form: field.form, type: field.type, label: field.label },
    timepoints: tps.map((key) => ({ key, label: timepointLabel(key) })),
    series: sample.map(toSeries),
    medians,
    nSubjects: bySubject.size,
    highlight,
    excluded,
  };
}
