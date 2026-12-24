/**
 * Compares the TypeScript port with the pipeline's own output, for every dated
 * row of forms_derived.medication_derived. Needs the database: `pnpm test:parity`
 * (skipped in `pnpm test`). Read-only.
 *
 * If it fails, first check whether medication_data was rebuilt after
 * medication_derived; the two must come from the same run.
 */
import { Client } from "pg";
import { describe, expect, it } from "vitest";
import {
  type AgeReference,
  CLASS_KEYS,
  type ClassExposure,
  type ExposureMeasures,
  measuresAt,
  prepareMeds,
} from "../medication-exposure";
import { cleanMedDate, type MedRow } from "../medications";

type Value = string | number | boolean | null;

const doses = (base: string, e: ClassExposure, suffix = ""): Record<string, Value> => ({
  [`${base}_cumulative_prescribed${suffix}`]: e.cumulativePrescribed.value,
  [`${base}_cumulative_taken${suffix}`]: e.cumulativeTaken.value,
  [`${base}_prescribed_visit${suffix}`]: e.prescribedOnDay.value,
  [`${base}_taken_visit${suffix}`]: e.takenOnDay.value,
});

function toColumns(m: ExposureMeasures): Record<string, Value> {
  return {
    inconclusive_meds: m.inconclusive,
    ...Object.fromEntries(CLASS_KEYS.map((k) => [`${k}_current`, m.current[k].value])),
    ...doses("ap_hal_eq_mg", m.ap.standard),
    ...doses("ap_hal_eq_mg", m.ap.leucht, "_leucht"),
    ...doses("bzd_eq_mg", m.bzd),
    ap_days: m.ap.standard.days.value,
    ap_history: m.ap.standard.history.value,
    bzd_days: m.bzd.days.value,
    bzd_history: m.bzd.history.value,
    ever_prescribed_any_psychotropic: m.everPsychotropic.value,
    age_first_prescribed_any_psychotropic: m.ageFirstPsychotropic.value,
  };
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function same(a: Value, raw: unknown): boolean {
  if (a === null || raw === null) return a === null && raw === null;
  if (typeof a !== "number") return a === raw;
  const b = Number(raw);
  return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
}

describe.skipIf(!process.env.PARITY)("parity with forms_derived.medication_derived", () => {
  it("matches every measure on every dated row", { timeout: 120_000 }, async () => {
    const client = new Client({
      connectionString: process.env.DATABASE_URL,
      options: "-c default_transaction_read_only=on -c statement_timeout=60000",
    });
    await client.connect();
    try {
      const derived = await client.query(
        "select *, to_char(interview_date, 'YYYY-MM-DD') as on_date from forms_derived.medication_derived where interview_date is not null order by subject_id, timepoint",
      );
      const medRows = await client.query(
        "select *, to_char(start_date, 'YYYY-MM-DD') as s, to_char(end_date, 'YYYY-MM-DD') as e from forms_derived.medication_data",
      );
      // compute_medication.py versions without the end date fix (2026-12-21) store the
      // first day NOT prescribed as end_date and leave end_date_source empty.
      expect(
        medRows.rows.some((r) => r.end_date_source),
        "medication_data has no end_date_source: it was built by a compute_medication.py without the end date fix. Rebuild it first.",
      ).toBe(true);
      const ages = await client.query(
        `select d.subject_id, d.form_data ->> 'chrdemo_age_mos_chr' a1, d.form_data ->> 'chrdemo_age_mos_hc' a2, d.form_data ->> 'chrdemo_age_mos2' a3,
                left(d.form_data ->> 'chrdemo_interview_date', 10) on_date,
                (select left(c.form_data ->> 'chric_consent_date', 10) from forms.forms c
                 where c.subject_id = d.subject_id and c.form_name = 'informed_consent_run_sheet' and c.form_data ? 'chric_consent_date' limit 1) consent
         from forms.forms d where d.form_name = 'sociodemographics'`,
      );

      const meds = new Map<string, MedRow[]>();
      for (const r of medRows.rows) {
        const list = meds.get(r.subject_id) ?? [];
        meds.set(r.subject_id, list);
        list.push({
          sourceForm: r.source_form,
          medIdx: Number(r.med_idx),
          medId: Number(r.med_id),
          medName: r.med_name ?? "",
          medClass: r.med_class ?? "",
          indication: null,
          indicationComment: null,
          dosage: num(r.med_dosage),
          use: num(r.med_use),
          frequencyPerMonth: num(r.med_frequency_per_month),
          compliance: num(r.med_compliance),
          start: r.s,
          end: r.e,
          stopped: r.stopped_medication,
          durationDays: num(r.duration_days),
          durationSource: r.duration_source,
          startSource: r.start_date_source,
        });
      }
      const ageOf = new Map<string, AgeReference>();
      for (const r of ages.rows) {
        const ageMonths = [r.a1, r.a2, r.a3].map(Number).find((n) => n > 0 && n !== 99999 && n !== 999999);
        const date = cleanMedDate(r.on_date).date ?? cleanMedDate(r.consent).date;
        if (ageMonths && date) ageOf.set(r.subject_id, { ageMonths, date });
      }

      const mismatches: Record<string, string[]> = {};
      for (const row of derived.rows) {
        const got = toColumns(
          measuresAt(prepareMeds(meds.get(row.subject_id) ?? []), row.on_date, ageOf.get(row.subject_id) ?? null, {
            undatedFrom: null,
          }),
        );
        for (const [column, value] of Object.entries(got)) {
          expect(row).toHaveProperty(column);
          if (!same(value, row[column]))
            (mismatches[column] ??= []).push(`${row.subject_id}@${row.timepoint}: ours ${value}, pipeline ${row[column]}`);
        }
      }
      console.log(`Compared ${derived.rows.length} rows`);
      const summary = Object.fromEntries(
        Object.entries(mismatches).map(([k, v]) => [k, { count: v.length, examples: v.slice(0, 5) }]),
      );
      expect(derived.rows.length).toBeGreaterThan(1000);
      expect(summary).toEqual({});
    } finally {
      await client.end();
    }
  });
});
