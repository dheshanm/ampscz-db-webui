import { Reveal } from "@/components/reveal";
import { SubjectBarSkeleton } from "@/components/skeletons";
import { SubjectBar } from "@/components/subject/subject-header";
import { getLinkedField } from "@/lib/dictionary";
import { pickField, pickScope, routes } from "@/lib/routes";
import { requireUser } from "@/lib/session";

type Props = PageProps<"/subjects/[subjectId]/[event]/[form]">;

export default function FormHeader(props: Props) {
  return (
    <Reveal fallback={<SubjectBarSkeleton />}>
      <Bar {...props} />
    </Reveal>
  );
}

async function Bar({ params, searchParams }: Props) {
  await requireUser();
  const { subjectId, event, form } = await params;
  const query = await searchParams;
  const scope = pickScope(query);
  const { carried } = await getLinkedField(form, pickField(query));
  return <SubjectBar subjectId={subjectId} scope={scope} hrefFor={(id) => routes.form(id, event, form, scope, carried)} />;
}
