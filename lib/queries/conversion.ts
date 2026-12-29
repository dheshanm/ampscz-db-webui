import "server-only";

import { sql } from "kysely";
import { cacheLife } from "next/cache";
import { db } from "../db";

export interface Conversion {
  /** "YYYY-MM-DD" */
  date: string | null;
  /** The visit before or at which it happened: "month_6". */
  timepoint: string | null;
}

/** The study's record of a conversion to psychosis (conversion form). null = none recorded. */
export async function getSubjectConversion(subjectId: string): Promise<Conversion | null> {
  "use cache";
  cacheLife("hours");

  const row = await db
    .selectFrom("forms_derived.conversion_status")
    // As text: `pg` would read the timestamp as local time.
    .select(["converted_visit", sql<string | null>`to_char(conversion_date, 'YYYY-MM-DD')`.as("date")])
    .where("subject_id", "=", subjectId)
    .where("converted", "=", true)
    .executeTakeFirst();
  return row ? { date: row.date, timepoint: row.converted_visit } : null;
}
