import "server-only";

import { sql } from "kysely";
import { cacheLife } from "next/cache";
import { db } from "../db";
import type { DrugEntry, UsageRow } from "../equivalents-usage";

/** Who takes what: the number of records per subject and medication, "no meds" answers aside. */
export async function getMedicationUsage(): Promise<UsageRow[]> {
  "use cache";
  cacheLife("hours");

  const rows = await db
    .selectFrom("forms_derived.medication_data")
    .select(["subject_id", "med_id", "med_name", "med_class", sql<number>`count(*)::int`.as("entries")])
    .where("med_class", "!=", "NO_MEDS")
    .groupBy(["subject_id", "med_id", "med_name", "med_class"])
    .execute();

  return rows.map((r) => ({
    subject: r.subject_id ?? "",
    medId: Number(r.med_id),
    medName: r.med_name ?? "",
    medClass: r.med_class ?? "",
    entries: r.entries,
  }));
}

/** Every record of these medications, with its dose. */
export async function getDrugEntries(medIds: number[]): Promise<DrugEntry[]> {
  "use cache";
  cacheLife("hours");

  if (medIds.length === 0) return [];
  const rows = await db
    .selectFrom("forms_derived.medication_data")
    .select(["subject_id", "med_id", "med_name", "med_class", "med_dosage", "med_use", "med_frequency_per_month"])
    .where("med_id", "in", medIds.map(String))
    .execute();

  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return rows.map((r) => ({
    subject: r.subject_id ?? "",
    medId: Number(r.med_id),
    medName: r.med_name ?? "",
    medClass: r.med_class ?? "",
    dosage: num(r.med_dosage),
    use: num(r.med_use),
    frequencyPerMonth: num(r.med_frequency_per_month),
  }));
}
