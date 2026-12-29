/**
 * Checks the SCID rules against the database: every variable exists, the counts agree with the form's own
 * totals, and the results with plain SQL. Needs the database: `pnpm test:scid` (skipped in `pnpm test`). Read-only.
 */
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseEvent } from "../events";
import { CURRENT_MANIC_TOTAL, DIAGNOSES, type Gate, PSYCHOTIC_SYMPTOMS, SCID_FORM, scidVar } from "../scid/catalog";
import { evaluateScid, hasRatings, type ScidData, sectionCount } from "../scid/evaluate";

const gateField = (g: Gate) => (typeof g === "string" ? g : g.field);

describe.skipIf(!process.env.SCID_DB)("SCID rules and the database", () => {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    options: "-c default_transaction_read_only=on -c statement_timeout=120000",
  });
  let records: { event: string; data: ScidData }[] = [];

  beforeAll(async () => {
    await client.connect();
    // As getSubjectValues: with the checkboxes that ProNET has in the "uncategorized" row.
    const { rows } = await client.query<{ event: string; form: ScidData; other: ScidData | null }>(
      `select s.event_name as event, s.form_data as form,
         (select jsonb_object_agg(e.key, e.value) from jsonb_each(u.form_data) e where e.key like 'chrscid\\_%') as other
       from forms.forms s
       left join forms.forms u
         on u.subject_id = s.subject_id and u.event_name = s.event_name and u.form_name = 'uncategorized'
       where s.form_name = $1`,
      [SCID_FORM],
    );
    records = rows.map((r) => ({ event: r.event, data: { ...r.other, ...r.form } })).filter((r) => hasRatings(r.data));
  }, 180_000);
  afterAll(() => client.end());

  it("only reads variables of the data dictionary", async () => {
    const names = new Set([
      ...DIAGNOSES.flatMap((d) => [
        ...d.episodes.flatMap((e) => [
          e.field,
          ...e.ruledOutBy.map(gateField),
          ...(e.currentIf ? [e.currentIf.field] : []),
          ...(e.details ?? []).map((x) => x.field),
        ]),
        ...d.criteria.flatMap((s) => [...s.items.map((i) => i.field), ...(s.count ? [s.count.total] : [])]),
      ]),
      ...PSYCHOTIC_SYMPTOMS.flatMap((g) => g.items.map((i) => i.field)),
    ]);
    const { rows } = await client.query<{ field_name: string }>(
      "select field_name from forms.data_dictionary where form_name = $1",
      [SCID_FORM],
    );
    const known = new Set(rows.map((r) => r.field_name));
    expect([...names].filter((n) => !known.has(scidVar(n)))).toEqual([]);
  });

  it("counts the same symptoms as the form, except where its formula is wrong", () => {
    const differing: Record<string, number> = {};
    for (const { data } of records)
      for (const section of DIAGNOSES.flatMap((d) => d.criteria)) {
        const count = sectionCount(data, section);
        if (count && count.formTotal !== null) differing[section.count!.total] = (differing[section.count!.total] ?? 0) + 1;
      }
    console.log("Totals that differ from the items:", differing);
    const { [CURRENT_MANIC_TOTAL]: known = 0, ...others } = differing;
    expect(known).toBeGreaterThan(0);
    // A single past manic episode (a105) on 2026-12-29.
    expect(Object.values(others).reduce((a, b) => a + b, 0)).toBeLessThan(5);
  });

  it("finds the same results as SQL", async () => {
    const met = (key: string, timepoint: string) =>
      records.filter((r) => {
        const o = evaluateScid(r.data)[key];
        return r.event === `${timepoint}_arm_1` && o.state === "met" && (key !== "cannabis" || o.time === "current");
      }).length;
    const conditions = {
      "major-depressive": "form_data->>'chrscid_d28' = '3'",
      "bipolar-1": "form_data->>'chrscid_d3' = '3'",
      "other-psychotic": "form_data->>'chrscid_c50' = '3'",
      cannabis: "form_data->>'chrscid_e138_139' in ('2','3','4','5','6','7','8','9','10','11')",
    };
    for (const [key, condition] of Object.entries(conditions))
      for (const timepoint of ["baseline", "month_12", "month_24"]) {
        const { rows } = await client.query<{ n: number }>(
          `select count(*)::int as n from forms.forms where form_name = $1 and event_name = $2 and ${condition}`,
          [SCID_FORM, `${timepoint}_arm_1`],
        );
        expect(met(key, timepoint), `${key} at ${timepoint}`).toBe(rows[0].n);
      }
  });

  it("settles most diagnoses", () => {
    const states: Record<string, Record<string, number>> = {};
    for (const { event, data } of records) {
      if (parseEvent(event).timepoint !== "baseline") continue;
      for (const o of Object.values(evaluateScid(data))) {
        const row = (states[o.key] ??= {});
        const state = o.partial ? "partly" : o.state;
        row[state] = (row[state] ?? 0) + 1;
      }
    }
    console.table(states);
    expect(states["major-depressive"].notAssessed / records.length).toBeLessThan(0.2);
  });
});
