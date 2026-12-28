/** Texts of a medication entry, as shown on the timeline and in the table (pure). */
import { fmtNum } from "./format";
import { type CleanDate, fieldStates, formatStudyDay, studyDay, type TimelineRow } from "./medications";

/** Code first: the names of the special codes are long and get truncated. */
export const rowName = (r: TimelineRow) => (r.family.key === "unknown" ? `${r.med.medId}: ${r.med.medName}` : r.med.medName);

export function medUseLabel(r: TimelineRow, useLabels: Record<string, string>): string | null {
  if (fieldStates(r.med).use === "missing") return null;
  return r.med.use === 1 ? "daily" : r.med.use === 2 ? "intermittent" : (useLabels[String(r.med.use)] ?? String(r.med.use));
}

export function dateText(d: CleanDate, consent: string | null): string {
  if (d.date) return consent ? `${d.date} (${formatStudyDay(studyDay(d.date, consent))})` : d.date;
  if (d.reason) return `unknown: ${d.reason}, recorded as ${d.raw}`;
  return "unknown";
}

/** Dose and compliance as shown in the columns. Empty when not known. */
export const doseText = (r: TimelineRow) => (r.med.dosage === null ? "" : `${fmtNum(r.med.dosage)} mg`);
export const complianceText = (r: TimelineRow) => (r.med.compliance === null ? "" : `${fmtNum(r.med.compliance)}%`);
