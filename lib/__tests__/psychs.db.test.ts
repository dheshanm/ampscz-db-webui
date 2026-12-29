/**
 * Checks the PSYCHS rules against the database: every variable exists, the status is the form's, and the totals agree
 * with the study's calculated outcomes. Needs the database: `pnpm test:psychs` (skipped in `pnpm test`). Read-only.
 */
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  APSS_PARTS,
  BIPS_PARTS,
  CRITERIA,
  CRITERIA_OF_STATUS,
  LIFETIME_PARTS,
  PSYCHOSIS_PARTS,
  formOfCriteria,
  formOfSymptom,
  psychsVar,
  SYMPTOMS,
  type Version,
  VERSIONS,
} from "../psychs/catalog";
import { evaluatePsychs, type PsychsResult } from "../psychs/evaluate";
import type { RecordData } from "../record-values";

const versions = Object.keys(VERSIONS) as Version[];
const forms = versions.flatMap((v) => VERSIONS[v].forms);

/** Variables that the rules read, with their form. */
const variables = versions.flatMap((version) => {
  const criteria = formOfCriteria(version);
  const screening = version === "screening";
  const asked = CRITERIA.filter((c) => screening || !c.screeningOnly);
  const parts = new Set([
    ...(screening ? ["d1", "d2", "a1", "b0"] : ["d1", "d2", "c1"]),
    ...APSS_PARTS,
    ...BIPS_PARTS,
    ...Object.values(LIFETIME_PARTS),
    ...Object.values(PSYCHOSIS_PARTS[screening ? "screening" : "followUp"]),
    ...asked.flatMap((c) => c.symptomFields ?? []),
  ]);
  const overall = new Set([
    ...CRITERIA_OF_STATUS,
    "ac31",
    ...asked.flatMap((c) => c.fields),
    ...(screening ? [] : ["ac1_conv", "ac1_curr"]),
  ]);
  return [
    ...SYMPTOMS.flatMap(({ n }) => [...parts].map((p) => [psychsVar(version, `${n}${p}`), formOfSymptom(version, n)])),
    ...[...overall].map((name) => [psychsVar(version, name), criteria]),
    [psychsVar(version, "interview_date"), VERSIONS[version].forms[0]],
    ...Object.values(VERSIONS[version].missing).map((name) => [name, VERSIONS[version].forms[0]]),
  ];
});

describe.skipIf(!process.env.PSYCHS_DB)("PSYCHS rules and the database", () => {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    options: "-c default_transaction_read_only=on -c statement_timeout=120000",
  });
  let results: { key: string; result: PsychsResult }[] = [];

  beforeAll(async () => {
    await client.connect();
    // Only the variables that are read: whole records are about 100 times as large.
    const { rows } = await client.query<{ key: string; data: RecordData }>(
      `select f.subject_id || ' ' || f.event_name as key, jsonb_object_agg(e.key, e.value) as data
       from forms.forms f, jsonb_each(f.form_data) e
       where f.form_name = any($1) and e.key = any($2)
       group by 1`,
      [forms, variables.map(([name]) => name)],
    );
    results = rows.flatMap(({ key, data }) => {
      const result = evaluatePsychs(data);
      return result ? [{ key, result }] : [];
    });
  }, 180_000);
  afterAll(() => client.end());

  it("only reads variables of the data dictionary, in the form where they are", async () => {
    const { rows } = await client.query<{ field_name: string; form_name: string }>(
      "select field_name, form_name from forms.data_dictionary where form_name = any($1)",
      [forms],
    );
    const known = new Map(rows.map((r) => [r.field_name, r.form_name]));
    expect(variables.filter(([name, form]) => known.get(name) !== form)).toEqual([]);
  });

  it("finds the same statuses as SQL", async () => {
    const { rows } = await client.query<{ status: string; n: number }>(
      `with v as (
         select f.form_data d,
           case when f.form_name = 'psychs_p9ac32' then 'chrpsychs_scr_' when f.form_name = 'psychs_p9ac32_fu' then 'chrpsychs_fu_'
             else 'hcpsychs_fu_' end p
         from forms.forms f where f.form_name = any($1))
       select d ->> (p || 'ac31') as status, count(*)::int as n from v where d ->> (p || 'ac31') is not null group by 1`,
      [versions.map(formOfCriteria)],
    );
    const count = (status: string) => results.filter((r) => r.result.status === status).length;
    const sql = Object.fromEntries(rows.map((r) => [r.status, r.n]));
    console.log("Statuses:", sql, "never:", count("never"), "undetermined:", count("undetermined"));
    // A few records have a status without any rating of the past month.
    const found = ["psychosis", "progression", "persistence", "partialRemission", "fullRemission"].map(count);
    found.forEach((n, i) => expect(Math.abs(n - (sql[i + 1] ?? 0)), `status ${i + 1}`).toBeLessThan(5));
    expect(count("undetermined") / results.length).toBeLessThan(0.05);
  });

  it("has the P-numbers and titles of the form", async () => {
    const { rows } = await client.query<{ form: string; header: string }>(
      `select form_name as form, section_header as header from forms.data_dictionary
       where form_name = any($1) and section_header ~ 'P[0-9]+ - '`,
      [forms],
    );
    const plain = (html: string) =>
      html
        .replace(/<[^>]+>|&nbsp;/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    for (const version of versions)
      for (const { n, formTitle } of SYMPTOMS) {
        const headers = rows.filter((r) => r.form === formOfSymptom(version, n)).map((r) => plain(r.header));
        expect(headers, `${version} P${n}`).toContain(`P${n} - ${formTitle}`);
      }
  });

  it("finds the same criteria as SQL, and symptoms for them", async () => {
    const { rows } = await client.query<{ key: string; n: number }>(
      `select e.key, count(*)::int as n
       from forms.forms f, jsonb_each(f.form_data) e
       where f.form_name = any($1) and e.key ~ '_ac[0-9]+$' and e.value #>> '{}' = '1'
       group by 1`,
      [versions.map(formOfCriteria)],
    );
    const sql = new Map(rows.map((r) => [r.key, r.n]));
    let met = 0;
    let without = 0;
    for (const version of versions)
      for (const c of CRITERIA) {
        if (c.screeningOnly && version !== "screening") continue;
        const found = results
          .filter((r) => r.result.version === version)
          .map((r) => r.result.criteria.find((x) => x.key === c.key)!)
          .filter((x) => x.state === "met");
        for (const field of c.fields) {
          const name = psychsVar(version, field);
          // A few records have criteria without any rating of the past month.
          expect(Math.abs(found.filter((x) => x.field === name).length - (sql.get(name) ?? 0)), name).toBeLessThan(8);
        }
        if (c.symptomFields || c.key === "psychosis") {
          met += found.length;
          without += found.filter((x) => x.symptoms.length === 0).length;
        }
      }
    console.log(`Criteria met: ${met}, ${without} of them without a symptom`);
    expect(without / met).toBeLessThan(0.005);
  });

  it("has the totals of the calculated outcomes", async () => {
    const { rows } = await client.query<{ key: string; variable: string; value: string }>(
      `select subject_id || ' ' || redcap_event_name as key, variable, value from forms_derived.calculated_outcomes
       where form_name = 'psychs' and variable in ('psychs_pos_tot', 'sips_pos_tot', 'caarms_pos_tot')`,
    );
    const theirs = new Map(rows.map((r) => [`${r.key} ${r.variable}`, Number(r.value)]));
    for (const score of ["psychs", "sips", "caarms"] as const) {
      const both = results.flatMap(({ key, result }) => {
        const [a, b] = [result.scores[score], theirs.get(`${key} ${score}_pos_tot`)];
        return a === null || b === undefined ? [] : [a === b];
      });
      const same = both.filter(Boolean).length;
      console.log(`${score}: ${same} of ${both.length} visits agree`);
      expect(both.length).toBeGreaterThan(10_000);
      expect(same / both.length, score).toBeGreaterThan(0.995);
    }
  });
});
