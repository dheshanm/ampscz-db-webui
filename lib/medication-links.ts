import { isNoMeds, medKey, medNameVariable, type MedRow } from "./medications";
import { routes, type Scope, withScope } from "./routes";

/**
 * Variable of a medication form -> its entry on the timeline: the way back from the bars, which lead
 * to that variable. "No meds" answers have none, as the timeline can't scroll to those.
 */
export function timelineLinks(meds: MedRow[], form: string, subjectId: string, scope: Scope): Record<string, string> {
  return Object.fromEntries(
    meds
      .filter((med) => med.sourceForm === form && !isNoMeds({ med }))
      .map((med) => [medNameVariable(med), withScope(routes.medication(subjectId, med.medId, medKey(med)), scope)]),
  );
}
