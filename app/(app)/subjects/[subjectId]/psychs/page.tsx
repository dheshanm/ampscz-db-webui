import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { Psychs } from "@/components/psychs/psychs";
import { Reveal } from "@/components/reveal";
import { PsychsSkeleton } from "@/components/skeletons";
import { SubjectTabs } from "@/components/subject/subject-header";
import { studyDay } from "@/lib/medications";
import { VERSIONS } from "@/lib/psychs/catalog";
import { psychsHistory } from "@/lib/psychs/history";
import { getSubjectConversion } from "@/lib/queries/conversion";
import { getSubjectValues } from "@/lib/queries/forms";
import { getSubjectConsentDate } from "@/lib/queries/medications";
import { pickScope, routes } from "@/lib/routes";
import { requireUser } from "@/lib/session";

type Props = PageProps<"/subjects/[subjectId]/psychs">;

export default function PsychsPage({ params, searchParams }: Props) {
  return (
    <Reveal fallback={<PsychsSkeleton />}>
      <PsychsContent params={params} searchParams={searchParams} />
    </Reveal>
  );
}

async function PsychsContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  await requireUser();
  const { subjectId } = await params;
  const scope = pickScope(await searchParams);

  const [values, consent, conversion] = await Promise.all([
    getSubjectValues(subjectId),
    getSubjectConsentDate(subjectId),
    getSubjectConversion(subjectId),
  ]);
  const visits = psychsHistory(values);
  const dayOf = (date: string | null) => (date && consent ? studyDay(date, consent) : null);

  return (
    <>
      <SubjectTabs subjectId={subjectId} scope={scope} activeView="psychs" />
      <KeyboardNav bindings={{ g: routes.subject(subjectId, scope) }} />
      {visits.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No PSYCHS is recorded for {subjectId}.
        </div>
      ) : (
        <Psychs
          visits={visits.map((v) => {
            const version = v.result?.version ?? (v.event.startsWith("screening") ? "screening" : "followUp");
            const [first, second] = VERSIONS[version].forms.map((form) => routes.form(subjectId, v.event, form, scope));
            return { ...v, day: dayOf(v.date), href: first, criteriaHref: second };
          })}
          conversion={conversion && { ...conversion, day: dayOf(conversion.date) }}
        />
      )}
    </>
  );
}
