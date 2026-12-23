import { MedicationTimeline } from "@/components/medications/medication-timeline";
import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { Reveal } from "@/components/reveal";
import { MedicationsSkeleton } from "@/components/skeletons";
import { SubjectHeader, subjectNavBindings } from "@/components/subject/subject-header";
import { getField } from "@/lib/dictionary";
import { lastUpdates, medKey, medNameVariable, toTimelineRows } from "@/lib/medications";
import {
  getMedicationFormUpdates,
  getSubjectAgeReference,
  getSubjectConsentDate,
  getSubjectMedications,
  getSubjectVisitDates,
  getToday,
} from "@/lib/queries/medications";
import { getSubject } from "@/lib/queries/subjects";
import { pickScope, routes } from "@/lib/routes";
import { requireUser } from "@/lib/session";

type Props = PageProps<"/subjects/[subjectId]/medications">;

export default function MedicationsPage({ params, searchParams }: Props) {
  return (
    <Reveal fallback={<MedicationsSkeleton />}>
      <MedicationsContent params={params} searchParams={searchParams} />
    </Reveal>
  );
}

async function MedicationsContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  await requireUser();
  const { subjectId } = await params;
  const scope = pickScope(await searchParams);
  const hrefFor = (id: string) => routes.medications(id, scope);

  const consentDate = getSubjectConsentDate(subjectId);
  const [meds, formUpdates, consent, age, visits, subject, useField, today, bindings] = await Promise.all([
    getSubjectMedications(subjectId),
    getMedicationFormUpdates(subjectId),
    consentDate,
    consentDate.then((d) => getSubjectAgeReference(subjectId, d)),
    getSubjectVisitDates(subjectId),
    getSubject(subjectId),
    getField("chrpharm_med1_use"),
    getToday(),
    subjectNavBindings(subjectId, scope, hrefFor),
  ]);

  const data = toTimelineRows(meds, consent, today);

  // Each entry links to its medication in the source form: past history is a
  // screening form, current treatment a floating form, on the subject's arm.
  const arm = subject?.cohort === "HC" ? 2 : 1;
  const hrefs = Object.fromEntries(
    [...data.rows.map((r) => r.med), ...data.noMeds].map((med) => {
      const event = `${med.sourceForm.startsWith("past") ? "screening" : "floating_forms"}_arm_${arm}`;
      return [medKey(med), routes.form(subjectId, event, med.sourceForm, scope, medNameVariable(med))];
    }),
  );
  const useLabels = Object.fromEntries((useField?.choices ?? []).map((c) => [c.code, c.label]));

  return (
    <>
      <SubjectHeader subjectId={subjectId} scope={scope} hrefFor={hrefFor} activeView="medications" />
      <KeyboardNav bindings={{ ...bindings, g: routes.subject(subjectId, scope) }} />
      <MedicationTimeline
        data={data}
        updates={lastUpdates(formUpdates, today)}
        today={today}
        consent={consent}
        visits={visits}
        age={age}
        useLabels={useLabels}
        hrefs={hrefs}
      />
    </>
  );
}
