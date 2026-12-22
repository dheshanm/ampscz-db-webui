import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { Reveal } from "@/components/reveal";
import { RecordGridSkeleton } from "@/components/skeletons";
import { RecordGrid } from "@/components/subject/record-grid";
import { SubjectHeader, subjectNavBindings } from "@/components/subject/subject-header";
import { getDictionaryFormOrder } from "@/lib/dictionary";
import { getSubjectRecords } from "@/lib/queries/subjects";
import { pickScope, routes } from "@/lib/routes";
import { requireUser } from "@/lib/session";

export default function SubjectPage({ params, searchParams }: PageProps<"/subjects/[subjectId]">) {
  return (
    <Reveal fallback={<RecordGridSkeleton />}>
      <SubjectContent params={params} searchParams={searchParams} />
    </Reveal>
  );
}

async function SubjectContent({ params, searchParams }: Pick<PageProps<"/subjects/[subjectId]">, "params" | "searchParams">) {
  await requireUser();
  const { subjectId } = await params;
  const scope = pickScope(await searchParams);
  const hrefFor = (id: string) => routes.subject(id, scope);

  const [records, formOrder, bindings] = await Promise.all([
    getSubjectRecords(subjectId),
    getDictionaryFormOrder(),
    subjectNavBindings(subjectId, scope, hrefFor),
  ]);

  return (
    <>
      <SubjectHeader subjectId={subjectId} scope={scope} hrefFor={hrefFor} activeView="records" />
      <KeyboardNav bindings={bindings} />
      <RecordGrid subjectId={subjectId} records={records} formOrder={formOrder} scope={scope} />
    </>
  );
}
