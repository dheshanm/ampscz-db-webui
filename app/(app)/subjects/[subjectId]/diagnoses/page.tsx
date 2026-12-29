import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { Reveal } from "@/components/reveal";
import { Diagnoses } from "@/components/scid/diagnoses";
import { DiagnosesSkeleton } from "@/components/skeletons";
import { SubjectTabs } from "@/components/subject/subject-header";
import { getFormFields } from "@/lib/dictionary";
import { studyDay } from "@/lib/medications";
import { getFormAcrossEvents, getSubjectValues } from "@/lib/queries/forms";
import { getSubjectConsentDate } from "@/lib/queries/medications";
import { pickScope, routes } from "@/lib/routes";
import { SCID_FORM } from "@/lib/scid/catalog";
import { scidHistory } from "@/lib/scid/history";
import { findSchizotypal, SCHIZOTYPAL_FORM } from "@/lib/scid/schizotypal";
import { diagnosisRows, symptomRows } from "@/lib/scid/table";
import { requireUser } from "@/lib/session";

type Props = PageProps<"/subjects/[subjectId]/diagnoses">;

export default function DiagnosesPage({ params, searchParams }: Props) {
  return (
    <Reveal fallback={<DiagnosesSkeleton />}>
      <DiagnosesContent params={params} searchParams={searchParams} />
    </Reveal>
  );
}

async function DiagnosesContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  await requireUser();
  const { subjectId } = await params;
  const scope = pickScope(await searchParams);

  const [records, values, consent, fields] = await Promise.all([
    getFormAcrossEvents(subjectId, SCID_FORM),
    // For the checkboxes, which aren't all in the form's own record.
    getSubjectValues(subjectId),
    getSubjectConsentDate(subjectId),
    getFormFields(SCID_FORM),
  ]);

  const dataAt = (event: string) => values[event] ?? {};
  const visits = scidHistory(records.map(({ event }) => ({ event, data: dataAt(event) })));
  const symptoms = symptomRows(visits, dataAt);
  const schizotypal = findSchizotypal(values);
  const dayOf = (date: string | null) => (date && consent ? studyDay(date, consent) : null);
  const symptomFields = new Set(symptoms.flatMap((g) => g.rows.map((r) => r.field)));

  return (
    <>
      <SubjectTabs subjectId={subjectId} scope={scope} activeView="diagnoses" />
      <KeyboardNav bindings={{ g: routes.subject(subjectId, scope) }} />
      {visits.length === 0 && !schizotypal ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No SCID is recorded for {subjectId}.
        </div>
      ) : (
        <Diagnoses
          visits={visits.map(({ event, date, missing }) => ({
            event,
            date,
            day: dayOf(date),
            missing,
            href: routes.form(subjectId, event, SCID_FORM, scope),
          }))}
          diagnoses={diagnosisRows(visits, dataAt)}
          personality={
            schizotypal && {
              result: schizotypal,
              day: dayOf(schizotypal.date),
              href: routes.form(subjectId, schizotypal.event, SCHIZOTYPAL_FORM, scope),
            }
          }
          symptoms={symptoms}
          questions={Object.fromEntries(fields.filter((f) => symptomFields.has(f.name)).map((f) => [f.name, f.label]))}
        />
      )}
    </>
  );
}
