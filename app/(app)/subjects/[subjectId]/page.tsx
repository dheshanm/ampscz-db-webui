import { Reveal } from "@/components/reveal";
import { RecordGridSkeleton } from "@/components/skeletons";
import { RecordGrid } from "@/components/subject/record-grid";
import { SubjectTabs } from "@/components/subject/subject-header";
import { getDictionaryFormOrder } from "@/lib/dictionary";
import { getSubjectRecords } from "@/lib/queries/subjects";
import { pickScope } from "@/lib/routes";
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

  const [records, formOrder] = await Promise.all([getSubjectRecords(subjectId), getDictionaryFormOrder()]);

  return (
    <>
      <SubjectTabs subjectId={subjectId} scope={scope} activeView="records" />
      <RecordGrid subjectId={subjectId} records={records} formOrder={formOrder} scope={scope} />
    </>
  );
}
