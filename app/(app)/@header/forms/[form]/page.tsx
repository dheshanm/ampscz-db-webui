import { PageTitle } from "@/components/nav/page-title";
import { Reveal } from "@/components/reveal";
import { PageTitleSkeleton } from "@/components/skeletons";
import { humanize } from "@/lib/format";

type Props = PageProps<"/forms/[form]">;

export default function FormDetailHeader({ params }: Props) {
  return (
    <Reveal fallback={<PageTitleSkeleton />}>
      <Title params={params} />
    </Reveal>
  );
}

async function Title({ params }: Pick<Props, "params">) {
  return <PageTitle>{humanize((await params).form)}</PageTitle>;
}
