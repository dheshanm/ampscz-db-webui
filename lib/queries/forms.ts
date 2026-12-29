import "server-only";

import { sql } from "kysely";
import { cacheLife } from "next/cache";
import { checkboxFieldName, isUnchecked, pickCheckboxes } from "../choices";
import { db } from "../db";
import { getFormFields } from "../dictionary";
import { compareEvents } from "../events";

export type FormData = Record<string, unknown>;

export interface FormRecord {
  data: FormData;
  percent: number | null;
  nWithData: number;
  total: number | null;
  sourceMdate: string;
}

/** Checkbox fields with a tick. */
const checkedFields = (data: FormData) =>
  new Set(
    Object.keys(data)
      .filter((k) => !isUnchecked(data[k]))
      .map(checkboxFieldName),
  ).size;

/** Where ProNET's checkboxes are (see pickCheckboxes), with the status of each form. */
const UNCATEGORIZED = "uncategorized";

const checkboxesOf = async (form: string): Promise<ReadonlySet<string>> =>
  new Set((await getFormFields(form)).filter((f) => f.type === "checkbox").map((f) => f.name));

/**
 * A form's own values and its checkboxes from the `uncategorized` record of the visit. null without either: boxes that
 * are all empty say nothing, they are exported for every visit.
 */
function withCheckboxes(own: FormData | null, uncategorized: FormData | null, checkboxes: ReadonlySet<string>): FormData | null {
  const boxes = pickCheckboxes(uncategorized ?? {}, checkboxes);
  if (!own && Object.values(boxes).every(isUnchecked)) return null;
  return { ...boxes, ...own };
}

export async function getFormRecord(subjectId: string, event: string, form: string): Promise<FormRecord | null> {
  "use cache";
  cacheLife("hours");

  const checkboxes = await checkboxesOf(form);
  const rows = await db
    .selectFrom("forms.forms")
    .select(["form_name", "form_data", "percent_complete", "variables_with_data", "total_variables", "source_mdate"])
    .where("subject_id", "=", subjectId)
    .where("form_name", "in", checkboxes.size > 0 ? [form, UNCATEGORIZED] : [form])
    .where("event_name", "=", event)
    .execute();

  const own = rows.find((r) => r.form_name === form);
  const uncategorized = rows.find((r) => r.form_name === UNCATEGORIZED);
  const data = withCheckboxes(
    own ? ((own.form_data ?? {}) as FormData) : null,
    (uncategorized?.form_data ?? null) as FormData | null,
    checkboxes,
  );
  if (!data) return null;
  return {
    data,
    percent: own?.percent_complete ?? null,
    nWithData: own?.variables_with_data ?? checkedFields(data),
    total: own?.total_variables ?? null,
    sourceMdate: new Date((own ?? uncategorized)!.source_mdate).toISOString(),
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
export async function getFormAcrossEvents(subjectId: string, form: string): Promise<{ event: string; data: FormData }[]> {
  "use cache";
  cacheLife("hours");

  const checkboxes = await checkboxesOf(form);
  const rows = await db
    .selectFrom("forms.forms")
    .select(["form_name", "event_name", "form_data"])
    .where("subject_id", "=", subjectId)
    .where("form_name", "in", checkboxes.size > 0 ? [form, UNCATEGORIZED] : [form])
    .execute();

  const dataOf = (name: string, event: string) => {
    const row = rows.find((r) => r.form_name === name && r.event_name === event);
    return row ? ((row.form_data ?? {}) as FormData) : null;
  };
  return [...new Set(rows.map((r) => r.event_name))]
    .flatMap((event) => {
      const data = withCheckboxes(dataOf(form, event), dataOf(UNCATEGORIZED, event), checkboxes);
      return data ? [{ event, data }] : [];
    })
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

  return rows.map((r) => ({ event: r.event_name, n: r.n })).sort((a, b) => compareEvents(a.event, b.event));
}

/** Records with a value, per variable of a form (~1 s for the largest). Empty values are never stored. */
export async function getFormVariableCounts(form: string): Promise<Record<string, number>> {
  "use cache";
  cacheLife("hours");

  const checkboxes = await checkboxesOf(form);
  const [own, elsewhere] = await Promise.all([
    sql<{ key: string; n: number }>`
      select key, count(*)::int as n
      from forms.forms, jsonb_object_keys(form_data) as key
      where form_name = ${form}
      group by key`.execute(db),
    checkboxes.size > 0
      ? sql<{ key: string; n: number }>`
          select key, count(*)::int as n
          from forms.forms f
          join forms.forms u using (subject_id, event_name), jsonb_object_keys(u.form_data) as key
          where f.form_name = ${form} and u.form_name = ${UNCATEGORIZED} and key like '%\\_\\_\\_%'
          group by key`.execute(db)
      : null,
  ]);

  const counts: Record<string, number> = {};
  // A checkbox has a column per option, all present in the same records. No record has them in both places.
  const add = (rows: { key: string; n: number }[]) => {
    const perField = new Map<string, number>();
    for (const r of rows) {
      const name = checkboxFieldName(r.key);
      perField.set(name, Math.max(perField.get(name) ?? 0, r.n));
    }
    for (const [name, n] of perField) counts[name] = (counts[name] ?? 0) + n;
  };
  add(own.rows);
  add((elsewhere?.rows ?? []).filter((r) => checkboxes.has(checkboxFieldName(r.key))));
  return counts;
}
