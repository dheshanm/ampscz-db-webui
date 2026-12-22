import type { Metadata } from "next";
import Link from "@/components/nav/app-link";
import { Reveal } from "@/components/reveal";
import { SubjectsSkeleton } from "@/components/skeletons";
import { SubjectFilters } from "@/components/subject/subject-filters";
import { Badge } from "@/components/ui/badge";
import { listSubjects, scopeSubjects } from "@/lib/queries/subjects";
import { pickScope, routes } from "@/lib/routes";
import { requireUser } from "@/lib/session";
import { cn, DIM_WHILE_PENDING } from "@/lib/utils";

export const metadata: Metadata = { title: "Subjects" };

const PAGE = 300;

export default function SubjectsPage({ searchParams }: PageProps<"/subjects">) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Subjects</h1>
        <p className="text-sm text-muted-foreground">
          Filters carry over to subject pages: <kbd>j</kbd>/<kbd>k</kbd> step through this filtered list.
        </p>
      </div>
      <Reveal fallback={<SubjectsSkeleton />}>
        <SubjectsContent searchParams={searchParams} />
      </Reveal>
    </div>
  );
}

async function SubjectsContent({ searchParams }: Pick<PageProps<"/subjects">, "searchParams">) {
  await requireUser();
  const sp = await searchParams;
  const scope = pickScope(sp);
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const shown = Number(typeof sp.show === "string" ? sp.show : PAGE) || PAGE;

  const all = await listSubjects();
  const subjects = scopeSubjects(all, { ...scope, q });

  const networks = [...new Set(all.map((s) => s.network))].sort().map((n) => ({ value: n, label: n }));
  const siteMap = new Map(all.map((s) => [s.siteId, { value: s.siteId, label: `${s.siteId} · ${s.siteName}`, network: s.network }]));
  const sites = [...siteMap.values()].sort((a, b) => a.value.localeCompare(b.value));

  const moreParams = new URLSearchParams(
    Object.entries({ ...scope, q, show: String(shown + PAGE) }).filter((e): e is [string, string] => !!e[1]),
  );

  return (
    <div className="group space-y-3">
      <SubjectFilters networks={networks} sites={sites} />
      <p className="text-sm text-muted-foreground">
        {subjects.length.toLocaleString()} of {all.length.toLocaleString()} subjects
      </p>
      <div className={cn("overflow-x-auto rounded-lg border", DIM_WHILE_PENDING)}>
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Subject</th>
              <th className="px-3 py-2 font-medium">Network</th>
              <th className="px-3 py-2 font-medium">Site</th>
              <th className="px-3 py-2 font-medium">Cohort</th>
              <th className="px-3 py-2 text-right font-medium">Form records</th>
              <th className="px-3 py-2 font-medium">Last source update</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {subjects.slice(0, shown).map((s) => (
              <tr key={s.id} className="hover:bg-muted/40">
                <td className="px-3 py-1.5">
                  <Link href={routes.subject(s.id, scope)} className="font-mono font-medium hover:underline">
                    {s.id}
                  </Link>
                </td>
                <td className="px-3 py-1.5">{s.network}</td>
                <td className="px-3 py-1.5">
                  {s.siteId} <span className="text-muted-foreground">· {s.siteName}</span>
                </td>
                <td className="px-3 py-1.5">
                  {s.cohort && <Badge variant={s.cohort === "CHR" ? "default" : "outline"}>{s.cohort}</Badge>}
                </td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums">{s.nForms}</td>
                <td className="px-3 py-1.5 text-muted-foreground">{s.lastUpdated?.slice(0, 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {subjects.length > shown && (
        <Link href={`/subjects?${moreParams}`} scroll={false} className="text-sm text-primary hover:underline">
          Show {Math.min(PAGE, subjects.length - shown)} more…
        </Link>
      )}
    </div>
  );
}
