import "server-only";

import { sql } from "kysely";
import { cacheLife } from "next/cache";
import { checkboxFieldName } from "../choices";
import { db } from "../db";
import { getField } from "../dictionary";
import { type Cohort, sortEvents } from "../events";
import type { Scope } from "../routes";
import { neighborsOf, scopeSubjects } from "../subject-scope";
import { tryMarks } from "./annotations";

export interface SubjectSummary {
  id: string;
  siteId: string;
  siteName: string;
  network: string;
  cohort: Cohort | null;
  nForms: number;
  lastUpdated: string | null;
}

/** All subjects with forms data. ~3.5k rows, ~100 ms; cached for an hour. */
export async function listSubjects(): Promise<SubjectSummary[]> {
  "use cache";
  cacheLife("hours");

  const rows = await db
    .selectFrom("subjects as s")
    .innerJoin("site as si", "si.id", "s.site_id")
    .innerJoin(
      (eb) =>
        eb
          .selectFrom("forms.forms")
          .select([
            "subject_id",
            sql<number>`count(*)::int`.as("n_forms"),
            sql<Date>`max(source_mdate)`.as("last_mdate"),
            sql<number>`count(*) filter (where event_name like '%\\_arm\\_1')::int`.as("arm1"),
            sql<number>`count(*) filter (where event_name like '%\\_arm\\_2')::int`.as("arm2"),
          ])
          .groupBy("subject_id")
          .as("agg"),
      (join) => join.onRef("agg.subject_id", "=", "s.id"),
    )
    .select(["s.id", "s.site_id", "si.site_name", "si.network_id", "agg.n_forms", "agg.last_mdate", "agg.arm1", "agg.arm2"])
    .orderBy("s.id")
    .execute();

  return rows.map((r) => ({
    id: r.id,
    siteId: r.site_id ?? "",
    siteName: r.site_name,
    network: r.network_id ?? "",
    cohort: r.arm1 === 0 && r.arm2 === 0 ? null : r.arm2 > r.arm1 ? "HC" : "CHR",
    nForms: r.n_forms,
    lastUpdated: r.last_mdate ? new Date(r.last_mdate).toISOString() : null,
  }));
}

export async function getSubject(id: string): Promise<SubjectSummary | null> {
  return (await listSubjects()).find((s) => s.id === id) ?? null;
}

export async function getSubjectNeighbors(id: string, scope: Scope) {
  const [all, marks] = await Promise.all([listSubjects(), scope.mark ? tryMarks() : null]);
  return neighborsOf(id, all, scopeSubjects(all, scope, marks));
}

export interface RecordCell {
  form: string;
  event: string;
  percent: number | null;
  nWithData: number;
  total: number | null;
}

export interface SubjectRecords {
  events: string[];
  cells: RecordCell[];
  /** event -> form -> REDCap `<form>_complete` status (0 incomplete, 1 unverified, 2 complete). */
  statuses: Record<string, Record<string, number>>;
}

/** Everything needed for the record status grid, in one indexed query (PK prefix). */
export async function getSubjectRecords(subjectId: string): Promise<SubjectRecords> {
  "use cache";
  cacheLife("hours");

  const rows = await db
    .selectFrom("forms.forms")
    .select([
      "form_name",
      "event_name",
      "percent_complete",
      "variables_with_data",
      "total_variables",
      sql<Record<string, unknown> | null>`case when form_name = 'uncategorized' then (
        select jsonb_object_agg(key, value) from jsonb_each(form_data) where key like '%\\_complete'
      ) end`.as("statuses"),
      // ProNET's checkboxes, of all forms
      sql<string[] | null>`case when form_name = 'uncategorized' then (
        select jsonb_agg(key) from jsonb_each_text(form_data) where key like '%\\_\\_\\_%' and value = '1'
      ) end`.as("ticked"),
    ])
    .where("subject_id", "=", subjectId)
    .execute();

  const statuses: SubjectRecords["statuses"] = {};
  const cells: RecordCell[] = [];
  for (const r of rows) {
    if (r.form_name === "uncategorized") {
      const byForm: Record<string, number> = {};
      for (const [k, v] of Object.entries(r.statuses ?? {})) {
        const n = Number(v);
        if (!Number.isNaN(n)) byForm[k.slice(0, -"_complete".length)] = n;
      }
      statuses[r.event_name] = byForm;
      continue;
    }
    cells.push({
      form: r.form_name,
      event: r.event_name,
      percent: r.percent_complete,
      nWithData: r.variables_with_data,
      total: r.total_variables,
    });
  }

  // Ticked boxes of a form that has no record of its own at the visit
  const known = new Set(cells.map((c) => `${c.form}|${c.event}`));
  for (const r of rows) {
    const fields = new Set((r.ticked ?? []).map(checkboxFieldName));
    const byForm = new Map<string, number>();
    for (const name of fields) {
      const form = (await getField(name))?.form;
      if (form && !known.has(`${form}|${r.event_name}`)) byForm.set(form, (byForm.get(form) ?? 0) + 1);
    }
    for (const [form, nWithData] of byForm) cells.push({ form, event: r.event_name, percent: null, nWithData, total: null });
  }

  // Events with only a status row (no form data yet) are still real visits.
  return { events: sortEvents([...rows.map((r) => r.event_name)]), cells, statuses };
}
