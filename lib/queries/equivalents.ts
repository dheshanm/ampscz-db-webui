import "server-only";

import { sql } from "kysely";
import { cacheLife } from "next/cache";
import { db } from "../db";
import type { UsageRow } from "../equivalents-usage";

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
