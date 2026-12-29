import "server-only";

import { sql } from "kysely";
import { cacheLife } from "next/cache";
import { checkboxPrefix, isChoiceType, isUnchecked } from "../choices";
import type { DateAxis } from "../date-bins";
import { db } from "../db";
import { type Field, getField } from "../dictionary";
import { displayValue } from "../display";
import { compareEvents, parseEvent, TIMEPOINTS, timepointLabel } from "../events";
import { analyse, type Distribution, isDateVariable, type ValueRow } from "../explore-analysis";
import {
  choiceGroups,
  makeGrouping,
  makeVariableLookup,
  NUMERIC_SENTINELS,
  rangeGroups,
  type Split,
  type VariableGroups,
} from "../explore-groups";
import { isNumeric } from "../format";
import { studyDay } from "../medications";
import { hash, median } from "../stats";

/** Which records to include. */
interface Scope {
  event?: string;
  cohort?: string;
  network?: string;
  site?: string;
}

export interface ExploreFilter extends Scope {
  field: string;
  split?: Split;
  /** Variable to color by, with `split: "variable"`. */
  by?: string;
  axis?: DateAxis;
  /** Size of the date bins (see lib/date-bins.ts); automatic if absent. */
  unit?: string;
  /** Keep numeric sentinel codes (see NUMERIC_SENTINELS) in numeric charts. */
  keepSentinels?: boolean;
}

/**
 * One variable's values in every record of its form. Records without a value
 * are included with `null`, for the coverage. Field names are always bound
 * parameters.
 */
async function fetchValues(field: Field): Promise<ValueRow[]> {
  const own = await fetchFrom(field.form, field);
  if (field.type !== "checkbox") return own;

  // ProNET's boxes are in the visit's `uncategorized` record, those of all forms and also of visits without this form.
  const key = (r: ValueRow) => `${r.subject}|${r.event}`;
  const elsewhere = new Map((await fetchFrom("uncategorized", field)).filter(hasValue).map((r) => [key(r), r]));
  const known = new Set(own.map(key));
  return [
    ...own.map((r) => (hasValue(r) ? r : (elsewhere.get(key(r)) ?? r))),
    ...[...elsewhere.values()].filter((r) => !known.has(key(r)) && Object.values(r.value as object).some((v) => !isUnchecked(v))),
  ];
}

/** The variable's values in the records of `form`. */
async function fetchFrom(form: string, field: Field): Promise<ValueRow[]> {
  const prefix = checkboxPrefix(field.name);
  const valueExpr =
    field.type === "checkbox"
      ? sql<unknown>`(select jsonb_object_agg(key, value) from jsonb_each(f.form_data)
                      where left(key, ${prefix.length}) = ${prefix})`
      : sql<unknown>`f.form_data -> ${field.name}`;

  const rows = await db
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
    .where("f.form_name", "=", form)
    .execute();

  return rows.map((r) => ({
    subject: r.subject,
    event: r.event,
    site: r.site ?? "",
    network: r.network ?? "",
    value: r.value ?? null,
  }));
}

const hasValue = (r: ValueRow) => r.value !== null && r.value !== "";

const inScope = (f: Scope) => (r: ValueRow) =>
  (!f.event || r.event === f.event) &&
  (!f.cohort || parseEvent(r.event).cohort === f.cohort) &&
  (!f.network || r.network === f.network) &&
  (!f.site || r.site === f.site);

/** Consent date of every subject (chric_consent_date, as in getSubjectConsentDate). */
async function getConsentDates(): Promise<Map<string, string>> {
  "use cache";
  cacheLife("hours");

  const rows = await db
    .selectFrom("forms.forms")
    .select(["subject_id", sql<string | null>`left(form_data ->> 'chric_consent_date', 10)`.as("consent")])
    .where("form_name", "=", "informed_consent_run_sheet")
    .execute();
  return new Map(
    rows.flatMap((r) =>
      r.consent && /^\d{4}-\d{2}-\d{2}$/.test(r.consent) && r.consent >= "1910-01-01" ? [[r.subject_id, r.consent] as const] : [],
    ),
  );
}

/** Values of the variable to color by, looked up for each row. */
async function addVariable(rows: ValueRow[], name: string): Promise<{ rows: ValueRow[]; groups: VariableGroups }> {
  const field = await getField(name);
  if (!field) return { rows, groups: { groups: [], ordered: false } };
  const lookup = makeVariableLookup((await fetchValues(field)).filter(hasValue));
  const values = rows.map((r) => lookup(r.subject, r.event));
  const { keyOf, ...groups } = isChoiceType(field.type) ? choiceGroups(values, field.choices) : rangeGroups(values);
  return { rows: rows.map((r, i) => ({ ...r, variable: keyOf(values[i]) })), groups };
}

/** Shared by the chart and the list of records behind its bars, so that they can't disagree. */
async function load(filter: ExploreFilter) {
  const field = await getField(filter.field);
  if (!field) return null;

  const records = await fetchValues(field);
  let all = records.filter(hasValue);
  let variable: VariableGroups | undefined;
  if (filter.split === "variable" && filter.by) {
    ({ rows: all, groups: variable } = await addVariable(all, filter.by));
  }
  const rows = all.filter(inScope(filter));
  const split = filter.split === "variable" && !filter.by ? "none" : (filter.split ?? "none");
  const consent = filter.axis === "day" ? await getConsentDates() : undefined;
  const { distribution, assignments } = analyse(field, rows, makeGrouping(split, all, rows, variable), {
    axis: filter.axis,
    unit: filter.unit,
    keepSentinels: filter.keepSentinels,
    consent,
  });
  return { field, records, rows, distribution, assignments };
}

/** How many of the form's records have the variable. Networks differ: some variables exist in only one. */
export interface Coverage {
  records: number;
  recorded: number;
  subjects: number;
  networks: { network: string; records: number; recorded: number }[];
}

export interface DistributionResult {
  distribution: Distribution;
  coverage: Coverage;
}

export async function getDistribution(filter: ExploreFilter): Promise<DistributionResult | null> {
  "use cache";
  cacheLife("hours");

  const loaded = await load(filter);
  if (!loaded) return null;
  const { records, rows, distribution } = loaded;

  const networks = new Map<string, Coverage["networks"][number]>();
  let nRecords = 0;
  for (const r of records.filter(inScope(filter))) {
    nRecords++;
    if (!networks.has(r.network)) networks.set(r.network, { network: r.network, records: 0, recorded: 0 });
    const n = networks.get(r.network)!;
    n.records++;
    if (hasValue(r)) n.recorded++;
  }
  return {
    distribution,
    coverage: {
      records: nRecords,
      recorded: rows.length,
      subjects: new Set(rows.map((r) => r.subject)).size,
      networks: [...networks.values()].sort((a, b) => a.network.localeCompare(b.network)),
    },
  };
}

export interface ExploreRecord {
  subject: string;
  event: string;
  site: string;
  network: string;
  value: string;
  /** Days since consent, on the study-day axis. */
  studyDay: number | null;
  group: string;
}

const MAX_RECORDS = 200;

/** The records counted in one bar (`bar`), or in one group's part of it. */
export async function getExploreRecords(
  filter: ExploreFilter,
  bar: string,
  group?: string,
): Promise<{ total: number; records: ExploreRecord[]; distribution: Distribution } | null> {
  "use cache";
  cacheLife("hours");

  const loaded = await load(filter);
  if (!loaded) return null;
  const { field, rows, assignments, distribution } = loaded;
  const isDate = distribution.kind === "date";
  const consent = filter.axis === "day" ? await getConsentDates() : null;

  const picked = rows
    .map((row, i) => ({ row, a: assignments[i] }))
    .filter(({ a }) => a.bars.includes(bar) && (!group || a.group === group))
    .map(({ row, a }) => {
      const data = field.type === "checkbox" ? (row.value as Record<string, unknown>) : { [field.name]: row.value };
      const value = displayValue(field, data);
      const day = consent?.get(row.subject);
      return {
        subject: row.subject,
        event: row.event,
        site: row.site,
        network: row.network,
        value,
        studyDay: day && /^\d{4}-\d{2}-\d{2}/.test(value) && value >= "1910" ? studyDay(value.slice(0, 10), day) : null,
        group: a.group,
      };
    })
    .sort(
      (a, b) =>
        (isDate ? a.value.localeCompare(b.value) : 0) || a.subject.localeCompare(b.subject) || compareEvents(a.event, b.event),
    );
  return { total: picked.length, records: picked.slice(0, MAX_RECORDS), distribution };
}

/** Whether values over time can be drawn as lines. */
export const supportsTrajectory = (f: Field) => f.type !== "checkbox" && !isDateVariable(f, []);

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
  filter: Omit<Scope, "event"> & Pick<ExploreFilter, "field" | "keepSentinels"> & { highlight?: string; byCohort?: boolean },
): Promise<TrajectoryResult | null> {
  "use cache";
  cacheLife("hours");

  const field = await getField(filter.field);
  if (!field || field.type === "checkbox") return null;
  const rows = (await fetchValues(field)).filter(hasValue).filter(inScope(filter));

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

  const groupNames = filter.byCohort ? [...new Set([...bySubject.values()].map((s) => s.cohort))].sort() : ["All"];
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
