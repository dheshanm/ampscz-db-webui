import "server-only";

import { sql } from "kysely";
import { cacheLife } from "next/cache";
import { db } from "../db";
import { sortEvents } from "../events";
import type { AgeReference } from "../medication-exposure";
import { cleanMedDate, type FormUpdate, type MedRow } from "../medications";

/**
 * Today (UTC, "YYYY-MM-DD"). Cached, because a page that reads the clock at
 * request time (`connection()`) can't be prefetched beyond its skeleton.
 * May lag by up to an hour after midnight.
 */
export async function getToday(): Promise<string> {
  "use cache";
  cacheLife("minutes");
  return new Date().toISOString().slice(0, 10);
}

/**
 * A subject's rows from forms_derived.medication_data.
 * Dates are formatted in SQL ("YYYY-MM-DD") because `pg` parses
 * `timestamp without time zone` as local time, which would shift days.
 */
export async function getSubjectMedications(subjectId: string): Promise<MedRow[]> {
  "use cache";
  cacheLife("hours");

  const rows = await db
    .selectFrom("forms_derived.medication_data")
    .select([
      "source_form",
      "med_idx",
      "med_id",
      "med_name",
      "med_class",
      "med_indication",
      "med_indication_comment",
      "med_dosage",
      "med_use",
      "med_frequency_per_month",
      "med_compliance",
      "stopped_medication",
      "duration_days",
      "duration_source",
      "start_date_source",
      sql<string | null>`to_char(start_date, 'YYYY-MM-DD')`.as("start"),
      sql<string | null>`to_char(end_date, 'YYYY-MM-DD')`.as("end"),
    ])
    .where("subject_id", "=", subjectId)
    .execute();

  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return rows.map((r) => ({
    sourceForm: r.source_form ?? "",
    medIdx: Number(r.med_idx),
    medId: Number(r.med_id),
    medName: r.med_name ?? "",
    medClass: r.med_class ?? "",
    indication: r.med_indication,
    indicationComment: r.med_indication_comment,
    dosage: num(r.med_dosage),
    use: num(r.med_use),
    frequencyPerMonth: num(r.med_frequency_per_month),
    compliance: num(r.med_compliance),
    start: r.start,
    end: r.end,
    stopped: r.stopped_medication,
    durationDays: num(r.duration_days),
    durationSource: r.duration_source,
    startSource: r.start_date_source,
  }));
}

/**
 * Date of last data entry per medication form, as recorded (placeholders
 * included, see lastUpdates). REDCap: entered by the site. RPMS: the import
 * fills chrpharm_date_mod(_2) from LastModifiedDate, but not the past form.
 * Not forms.source_mdate: that is the date of the export file.
 */
export async function getMedicationFormUpdates(subjectId: string): Promise<FormUpdate[]> {
  "use cache";
  cacheLife("hours");

  return db
    .selectFrom("forms.forms")
    .select([
      "form_name as sourceForm",
      sql<string | null>`left(case form_name
        when 'current_pharmaceutical_treatment_floating_med_125' then form_data ->> 'chrpharm_date_mod'
        when 'current_pharmaceutical_treatment_floating_med_2650' then form_data ->> 'chrpharm_date_mod_2'
        else coalesce(form_data ->> 'chrpharm_entry_date', form_data ->> 'LastModifiedDate')
      end, 10)`.as("date"),
    ])
    .where("subject_id", "=", subjectId)
    .where("form_name", "in", [
      "past_pharmaceutical_treatment",
      "current_pharmaceutical_treatment_floating_med_125",
      "current_pharmaceutical_treatment_floating_med_2650",
    ])
    .execute();
}

/** Consent date (chric_consent_date), the same source as data.get_subject_consent_dates. */
export async function getSubjectConsentDate(subjectId: string): Promise<string | null> {
  "use cache";
  cacheLife("hours");

  const r = await db
    .selectFrom("forms.forms")
    .select(sql<string | null>`left(form_data ->> 'chric_consent_date', 10)`.as("consent"))
    .where("subject_id", "=", subjectId)
    .where(sql<boolean>`form_data ? 'chric_consent_date'`)
    .executeTakeFirst();
  const d = r?.consent ?? null;
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= "1910-01-01" ? d : null;
}

const AGE_MONTHS_VARIABLES = ["chrdemo_age_mos_chr", "chrdemo_age_mos_hc", "chrdemo_age_mos2"] as const;
const MISSING_CODES = new Set([-9, -3, 99999, 999999]);

/**
 * Age in months and the date it applies to, mirroring get_age_reference in
 * compute_medication_derived.py: the first positive chrdemo_age_mos_* value at
 * chrdemo_interview_date, falling back to the consent date.
 */
export async function getSubjectAgeReference(subjectId: string, consent: string | null): Promise<AgeReference | null> {
  "use cache";
  cacheLife("hours");

  const r = await db
    .selectFrom("forms.forms")
    .select([
      ...AGE_MONTHS_VARIABLES.map((v) => sql<string | null>`form_data ->> ${v}`.as(v)),
      sql<string | null>`form_data ->> 'chrdemo_interview_date'`.as("date"),
    ])
    .where("subject_id", "=", subjectId)
    .where("form_name", "=", "sociodemographics")
    .executeTakeFirst();
  if (!r) return null;

  const values = r as Record<string, string | null>;
  const ageMonths = AGE_MONTHS_VARIABLES.map((v) => (values[v] ? Number(values[v]) : NaN)).find(
    (n) => n > 0 && !MISSING_CODES.has(n),
  );
  const interview = /^\d{4}-\d{2}-\d{2}/.test(r.date ?? "") ? cleanMedDate(r.date).date : null;
  const date = interview ?? consent;
  return ageMonths !== undefined && date ? { ageMonths, date } : null;
}

export interface VisitDate {
  event: string;
  date: string;
}

/**
 * Estimated visit dates, mirroring data.estimate_event_date: per event, the
 * earliest valid *_interview_date on or after 2019-01-01, ignoring
 * sociodemographics, missing_data and digital biomarker forms.
 * Floating forms / other study are not visits and are skipped.
 */
export async function getSubjectVisitDates(subjectId: string): Promise<VisitDate[]> {
  "use cache";
  cacheLife("hours");

  const result = await sql<{ event_name: string; date: string }>`
    select f.event_name, min(left(e.value #>> '{}', 10)) as date
    from forms.forms f, jsonb_each(f.form_data) e
    where f.subject_id = ${subjectId}
      and e.key like '%\\_interview\\_date'
      and f.form_name not in ('sociodemographics', 'missing_data')
      and f.form_name not like 'digital\\_biomarkers%'
      and f.event_name not like 'floating\\_forms%'
      and f.event_name not like 'other\\_study%'
      and (e.value #>> '{}') ~ '^\\d{4}-\\d{2}-\\d{2}'
      and left(e.value #>> '{}', 10) >= '2019-01-01'
    group by f.event_name
  `.execute(db);

  const byEvent = new Map(result.rows.map((r) => [r.event_name, r.date]));
  return sortEvents(byEvent.keys()).map((event) => ({ event, date: byEvent.get(event)! }));
}
