import { Suspense } from "react";
import { KeyboardNav } from "@/components/nav/keyboard-nav";
import { RecordGrid } from "@/components/subject/record-grid";
import { SubjectHeader, subjectNavBindings } from "@/components/subject/subject-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getDictionaryFormOrder } from "@/lib/dictionary";
import { getSubjectRecords } from "@/lib/queries/subjects";
import { pickScope, routes } from "@/lib/routes";

export default function SubjectPage({ params, searchParams }: PageProps<"/subjects/[subjectId]">) {
  return (
    <Suspense fallback={<GridSkeleton />}>
      <SubjectContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SubjectContent({ params, searchParams }: Pick<PageProps<"/subjects/[subjectId]">, "params" | "searchParams">) {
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

function GridSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-[60vh] w-full" />
    </div>
  );
}
