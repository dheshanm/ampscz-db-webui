import { MedicationTimeline } from "@/components/medications/medication-timeline";
import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { Reveal } from "@/components/reveal";
import { MedicationsSkeleton } from "@/components/skeletons";
import { SubjectTabs } from "@/components/subject/subject-header";
import { getField } from "@/lib/dictionary";
import { lastUpdates, medEvent, medKey, medNameVariable, toTimelineRows } from "@/lib/medications";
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

  const consentDate = getSubjectConsentDate(subjectId);
  const [meds, formUpdates, consent, age, visits, subject, useField, today] = await Promise.all([
    getSubjectMedications(subjectId),
    getMedicationFormUpdates(subjectId),
    consentDate,
    consentDate.then((d) => getSubjectAgeReference(subjectId, d)),
    getSubjectVisitDates(subjectId),
    getSubject(subjectId),
    getField("chrpharm_med1_use"),
    getToday(),
  ]);

  const data = toTimelineRows(meds, consent, today);

  // Each entry links to its medication in the source form.
  const hrefs = Object.fromEntries(
    [...data.rows, ...data.noMeds].map(({ med }) => {
      const event = medEvent(med.sourceForm, subject?.cohort ?? null);
      return [medKey(med), routes.form(subjectId, event, med.sourceForm, scope, medNameVariable(med))];
    }),
  );
  const useLabels = Object.fromEntries((useField?.choices ?? []).map((c) => [c.code, c.label]));

  return (
    <>
      <SubjectTabs subjectId={subjectId} scope={scope} activeView="medications" />
      <KeyboardNav bindings={{ g: routes.subject(subjectId, scope) }} />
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
