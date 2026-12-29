import "server-only";

import {
  drugRows,
  entryDates,
  entryLabel,
  entryText,
  type Fact,
  mentionName,
  type RefInfo,
  type RefKey,
  variableLabel,
} from "../annotations/refs";
import { getField } from "../dictionary";
import { displayValue } from "../display";
import { doseKey } from "../medication-lanes";
import { complianceText, doseText, rowName } from "../medication-text";
import { indicationText, medEvent, medKey, medNameVariable, type TimelineRow, toTimelineRows } from "../medications";
import { pipeText } from "../piping";
import { routes } from "../routes";
import { getFormRecord } from "./forms";
import { getSubjectConsentDate, getSubjectMedications, getToday } from "./medications";
import { getSubject } from "./subjects";

/** Enough to recognize it: the link leads to the rest. */
const MAX_FACT = 300;
const MAX_ENTRIES = 6;

const fact = (label: string, value: string): Fact => ({
  label,
  value: value.length > MAX_FACT ? `${value.slice(0, MAX_FACT)}…` : value,
});

export async function getMedicationRows(subjectId: string): Promise<TimelineRow[]> {
  const [meds, consent, today] = await Promise.all([
    getSubjectMedications(subjectId),
    getSubjectConsentDate(subjectId),
    getToday(),
  ]);
  return toTimelineRows(meds, consent, today).rows;
}

/** Looks each reference up in the subject's data. One that isn't there, or not as it was, has a `problem`. */
export async function describeRefs(subjectId: string, keys: RefKey[]): Promise<RefInfo[]> {
  if (keys.length === 0) return [];
  const usesMeds = keys.some((k) => k.kind !== "variable");
  const [rows, subject] = await Promise.all([usesMeds ? getMedicationRows(subjectId) : [], getSubject(subjectId)]);

  return Promise.all(
    keys.map(async (key): Promise<RefInfo> => {
      switch (key.kind) {
        case "drug": {
          const own = drugRows(rows, key.medId);
          const path = routes.medication(subjectId, key.medId);
          if (own.length === 0) return missing(path, "This medication is no longer in the subject's data.");
          const facts = own.slice(0, MAX_ENTRIES).map((r) => fact(entryDates(r), doseText(r) ? doseKey(r.med) : "dose missing"));
          if (own.length > MAX_ENTRIES) facts.push(fact("", `and ${own.length - MAX_ENTRIES} more`));
          const latest = own[own.length - 1];
          return { label: rowName(latest), path, facts, family: latest.family.key, problem: null };
        }
        case "entry": {
          const row = rows.find((r) => medKey(r.med) === medKey(key));
          if (!row) return missing(routes.medications(subjectId), "This entry is no longer in the subject's data.");
          const event = medEvent(key.sourceForm, subject?.cohort ?? null);
          const indication = indicationText(row.med);
          return {
            label: entryLabel(row),
            path: routes.medication(subjectId, row.med.medId, row.key),
            formPath: routes.form(subjectId, event, key.sourceForm, {}, medNameVariable(row.med)),
            facts: [
              fact("Dose", doseText(row) ? doseKey(row.med) : "missing"),
              fact("Compliance", complianceText(row) || "not known"),
              fact("Dates", entryDates(row)),
              ...(indication ? [fact("Indication", indication)] : []),
            ],
            // The class of the drug that is there now would be wrong for the one mentioned.
            family: row.med.medId === key.medId ? row.family.key : null,
            problem: row.med.medId === key.medId ? null : `This entry now is: ${mentionName(row)}, ${entryText(row)}.`,
          };
        }
        case "variable": {
          const path = routes.form(subjectId, key.event, key.form, {}, key.field);
          const [field, record] = await Promise.all([getField(key.field), getFormRecord(subjectId, key.event, key.form)]);
          if (!field || field.form !== key.form || !record)
            return missing(path, "This variable is no longer in the subject's data.");
          return {
            label: variableLabel(key),
            path,
            facts: [fact("Label", pipeText(field.label, {})), fact("Value", displayValue(field, record.data) || "empty")].filter(
              (f) => f.value,
            ),
            family: null,
            problem: null,
          };
        }
      }
    }),
  );
}

const missing = (path: string, problem: string): RefInfo => ({ label: "", path, facts: [], family: null, problem });
