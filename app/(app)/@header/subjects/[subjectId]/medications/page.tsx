import { Reveal } from "@/components/reveal";
import { SubjectBarSkeleton } from "@/components/skeletons";
import { SubjectBar } from "@/components/subject/subject-header";
import { pickScope, routes } from "@/lib/routes";
import { requireUser } from "@/lib/session";

type Props = PageProps<"/subjects/[subjectId]/medications">;

export default function MedicationsHeader(props: Props) {
  return (
    <Reveal fallback={<SubjectBarSkeleton />}>
      <Bar {...props} />
    </Reveal>
  );
}

async function Bar({ params, searchParams }: Props) {
  await requireUser();
  const { subjectId } = await params;
  const scope = pickScope(await searchParams);
  return <SubjectBar subjectId={subjectId} scope={scope} hrefFor={(id) => routes.medications(id, scope)} />;
}
