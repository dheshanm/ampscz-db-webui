import "server-only";

import { sql } from "kysely";
import { cacheLife } from "next/cache";
import { checkboxFieldName } from "../choices";
import { db } from "../db";
import { compareEvents } from "../events";

export type FormData = Record<string, unknown>;

export interface FormRecord {
  data: FormData;
  percent: number | null;
  nWithData: number;
  total: number | null;
  sourceMdate: string;
}

export async function getFormRecord(
  subjectId: string,
  event: string,
  form: string,
): Promise<FormRecord | null> {
  "use cache";
  cacheLife("hours");

  const r = await db
    .selectFrom("forms.forms")
    .select(["form_data", "percent_complete", "variables_with_data", "total_variables", "source_mdate"])
    .where("subject_id", "=", subjectId)
    .where("form_name", "=", form)
    .where("event_name", "=", event)
    .executeTakeFirst();

  if (!r) return null;
  return {
    data: (r.form_data ?? {}) as FormData,
    percent: r.percent_complete,
    nWithData: r.variables_with_data,
    total: r.total_variables,
    sourceMdate: new Date(r.source_mdate).toISOString(),
  };
}

/**
 * All of a subject's values, merged per event across forms (incl. the
 * `uncategorized` status row). Branching logic reads fields from other forms in
 * the same event and, via [event][var], from other events.
 */
export async function getSubjectValues(subjectId: string): Promise<Record<string, FormData>> {
  "use cache";
  cacheLife("hours");

  const rows = await db
    .selectFrom("forms.forms")
    .select(["event_name", "form_data"])
    .where("subject_id", "=", subjectId)
    .execute();

  const byEvent: Record<string, FormData> = {};
  for (const r of rows) Object.assign((byEvent[r.event_name] ??= {}), r.form_data as FormData);
  return byEvent;
}

/** One form for one subject across all events (longitudinal view). */
export async function getFormAcrossEvents(
  subjectId: string,
  form: string,
): Promise<{ event: string; data: FormData }[]> {
  "use cache";
  cacheLife("hours");

  const rows = await db
    .selectFrom("forms.forms")
    .select(["event_name", "form_data"])
    .where("subject_id", "=", subjectId)
    .where("form_name", "=", form)
    .execute();

  return rows
    .map((r) => ({ event: r.event_name, data: (r.form_data ?? {}) as FormData }))
    .sort((a, b) => compareEvents(a.event, b.event));
}

export interface FormSummary {
  form: string;
  nRecords: number;
  nSubjects: number;
}

/** Per-instrument counts (~0.7 s full index scan; cached). */
export async function getFormsSummary(): Promise<FormSummary[]> {
  "use cache";
  cacheLife("hours");

  const rows = await db
    .selectFrom("forms.forms")
    .select([
      "form_name",
      sql<number>`count(*)::int`.as("n_records"),
      sql<number>`count(distinct subject_id)::int`.as("n_subjects"),
    ])
    .groupBy("form_name")
    .execute();

  return rows.map((r) => ({ form: r.form_name, nRecords: r.n_records, nSubjects: r.n_subjects }));
}

export async function getFormEventCounts(form: string): Promise<{ event: string; n: number }[]> {
  "use cache";
  cacheLife("hours");

  const rows = await db
    .selectFrom("forms.forms")
    .select(["event_name", sql<number>`count(*)::int`.as("n")])
    .where("form_name", "=", form)
    .groupBy("event_name")
    .execute();

  return rows
    .map((r) => ({ event: r.event_name, n: r.n }))
    .sort((a, b) => compareEvents(a.event, b.event));
}

/** Records with a value, per variable of a form (~0.6 s for the largest). Empty values are never stored. */
export async function getFormVariableCounts(form: string): Promise<Record<string, number>> {
  "use cache";
  cacheLife("hours");

  const { rows } = await sql<{ key: string; n: number }>`
    select key, count(*)::int as n
    from forms.forms, jsonb_object_keys(form_data) as key
    where form_name = ${form}
    group by key`.execute(db);

  const counts: Record<string, number> = {};
  // A checkbox has a column per option, all present in the same records.
  for (const r of rows) {
    const name = checkboxFieldName(r.key);
    counts[name] = Math.max(counts[name] ?? 0, r.n);
  }
  return counts;
}
