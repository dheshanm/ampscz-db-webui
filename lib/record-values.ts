/** Reading single values of a form's record (pure). Shared by the instruments with rules of their own (scid, psychs). */

import { isMissingCode } from "./choices";
import { cleanMedDate } from "./medications";

export type RecordData = Record<string, unknown>;

/** A recorded value. null for blanks and codes such as −3, −9, −99 and "NaN" (a formula without its inputs). */
export function valueAt(data: RecordData, field: string): string | null {
  const v = data[field];
  if (v === undefined || v === null || isMissingCode(v)) return null;
  const text = String(v).trim();
  return text === "" || text === "NaN" || text === "-99" ? null : text;
}

export function numberAt(data: RecordData, field: string): number | null {
  const v = valueAt(data, field);
  return v === null || !Number.isFinite(Number(v)) ? null : Number(v);
}

/** "YYYY-MM-DD", without the dates that stand for a missing one. */
export const dateAt = (data: RecordData, field: string): string | null => cleanMedDate(valueAt(data, field)).date;

const MISSING_REASONS: Record<string, string> = {
  M1: "Refused",
  M2: "No show",
  M3: "Not done by staff",
  M4: "Circumstances",
  M5: "Dropped out",
};

/** Why a form marked as missing wasn't done, in a few words. null = not marked. `more`: codes only this form has. */
export function missingReasonAt(
  data: RecordData,
  { missing, spec }: { missing: string; spec: string },
  more: Record<string, string> = {},
): string | null {
  if (valueAt(data, missing) !== "1") return null;
  return { ...MISSING_REASONS, ...more }[valueAt(data, spec) ?? ""] ?? "No reason given";
}
