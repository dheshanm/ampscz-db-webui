import { routes, type Scope } from "./routes";

/**
 * Subject-level views, rendered as tabs in the subject header.
 *
 * Extension point: to add a module such as medications
 * (forms_derived.medication_data: one row per medication with start/end dates
 * and days-from-consent, suited to a timeline/Gantt view):
 *   1. add `lib/queries/medications.ts` (cached query by subject_id),
 *   2. add `app/subjects/[subjectId]/medications/page.tsx`,
 *   3. register it below; the tab bar appears automatically once there are ≥2 views.
 */
export interface SubjectView {
  key: string;
  label: string;
  href: (subjectId: string, scope: Scope) => string;
}

export const SUBJECT_VIEWS: SubjectView[] = [
  { key: "records", label: "Record status", href: (id, scope) => routes.subject(id, scope) },
  { key: "medications", label: "Medications", href: (id, scope) => routes.medications(id, scope) },
  { key: "diagnoses", label: "Diagnoses", href: (id, scope) => routes.diagnoses(id, scope) },
  { key: "psychs", label: "PSYCHS", href: (id, scope) => routes.psychs(id, scope) },
];
