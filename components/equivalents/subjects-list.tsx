import Link from "@/components/nav/app-link";
import { drugMatcher, subjectDoses } from "@/lib/equivalents-usage";
import type { EquivalenceTable } from "@/lib/medication-equivalents";
import { getDrugEntries, getMedicationUsage } from "@/lib/queries/equivalents";
import { listSubjects } from "@/lib/queries/subjects";
import { routes } from "@/lib/routes";

/** The subjects behind a count, each linking to their medications. */
export async function SubjectsList({ table, drug }: { table: EquivalenceTable; drug: string }) {
  const [usage, all] = await Promise.all([getMedicationUsage(), listSubjects()]);
  const match = drugMatcher(table);
  const medIds = new Set(usage.filter((r) => match(r)?.id === drug).map((r) => r.medId));
  const subjects = subjectDoses(table, drug, await getDrugEntries([...medIds].sort((a, b) => a - b)));
  const info = new Map(all.map((s) => [s.id, s]));

  return (
    <table className="w-full text-sm">
      <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground [&_th]:px-4 [&_th]:py-2 [&_th]:font-medium">
        <tr>
          <th>Subject</th>
          <th>Site</th>
          <th>Cohort</th>
          <th className="text-right">Entries</th>
          <th className="w-2/5">Doses</th>
        </tr>
      </thead>
      <tbody className="divide-y [&_td]:px-4 [&_td]:py-1.5">
        {subjects.map((s) => {
          const subject = info.get(s.subject);
          return (
            <tr key={s.subject} className="align-baseline hover:bg-muted/40">
              <td>
                <Link
                  href={routes.medications(s.subject)}
                  prefetch={false}
                  className="font-mono underline-offset-2 hover:underline"
                >
                  {s.subject}
                </Link>
              </td>
              <td className="text-xs whitespace-nowrap" title={subject?.siteName ?? undefined}>
                {subject?.siteId} <span className="text-muted-foreground">{subject?.network}</span>
              </td>
              <td className="text-xs">{subject?.cohort}</td>
              <td className="text-right font-mono tabular-nums">{s.entries}</td>
              <td className="text-xs tabular-nums">{s.doses.map((d) => d ?? "dose missing").join(", ")}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
