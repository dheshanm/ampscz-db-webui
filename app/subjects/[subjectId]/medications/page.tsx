import { connection } from "next/server";
import { Suspense } from "react";
import { MedicationTimeline } from "@/components/medications/medication-timeline";
import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { SubjectHeader, subjectNavBindings } from "@/components/subject/subject-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getField } from "@/lib/dictionary";
import { lastUpdates, toTimelineRows } from "@/lib/medications";
import {
  getMedicationFormUpdates,
  getSubjectAgeReference,
  getSubjectConsentDate,
  getSubjectMedications,
  getSubjectVisitDates,
} from "@/lib/queries/medications";
import { getSubject } from "@/lib/queries/subjects";
import { pickScope, routes } from "@/lib/routes";

type Props = PageProps<"/subjects/[subjectId]/medications">;

export default function MedicationsPage({ params, searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <div className="space-y-3">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-[60vh] w-full" />
        </div>
      }
    >
      <MedicationsContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function MedicationsContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { subjectId } = await params;
  const scope = pickScope(await searchParams);
  const hrefFor = (id: string) => routes.medications(id, scope);

  const consentDate = getSubjectConsentDate(subjectId);
  const [meds, formUpdates, consent, age, visits, subject, useField, bindings] = await Promise.all([
    getSubjectMedications(subjectId),
    getMedicationFormUpdates(subjectId),
    consentDate,
    consentDate.then((d) => getSubjectAgeReference(subjectId, d)),
    getSubjectVisitDates(subjectId),
    getSubject(subjectId),
    getField("chrpharm_med1_use"),
    subjectNavBindings(subjectId, scope, hrefFor),
  ]);

  // "End date in the future" and the age of the last update need today's date: read it at request time only.
  await connection();
  const today = new Date().toISOString().slice(0, 10);
  const data = toTimelineRows(meds, consent, today);

  // Each entry links to its source record: past history is a screening form,
  // current treatment a floating form, on the subject's arm.
  const arm = subject?.cohort === "HC" ? 2 : 1;
  const hrefs = Object.fromEntries(
    data.rows.map((r) => [
      r.key,
      routes.form(subjectId, `${r.group === "past" ? "screening" : "floating_forms"}_arm_${arm}`, r.med.sourceForm, scope),
    ]),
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
