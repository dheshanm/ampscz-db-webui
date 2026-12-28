import { Star } from "lucide-react";
import { connection } from "next/server";
import Link from "@/components/nav/app-link";
import { Reveal } from "@/components/reveal";
import { OverviewSkeleton } from "@/components/skeletons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import type { Marks } from "@/lib/annotations/marks";
import { tryMarks } from "@/lib/queries/annotations";
import { listSubjects, type SubjectSummary } from "@/lib/queries/subjects";
import { requireUser } from "@/lib/session";

export default function OverviewPage() {
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        The data in <code>forms.forms</code>, as loaded by the ampscz-formsdb pipeline. Press{" "}
        <kbd className="rounded border px-1 font-mono text-xs">⌘K</kbd> to jump to a subject, form or variable.
      </p>
      <Reveal fallback={<OverviewSkeleton />}>
        <OverviewContent />
      </Reveal>
    </div>
  );
}

async function OverviewContent() {
  // Request-time only: never query the DB during `next build`.
  await connection();
  await requireUser();
  const [subjects, marks] = await Promise.all([listSubjects(), tryMarks()]);

  type Row = { siteId: string; siteName: string; network: string; CHR: number; HC: number; total: number };
  const bySite = new Map<string, Row>();
  const byNetwork = new Map<string, { CHR: number; HC: number; total: number }>();
  for (const s of subjects) {
    const row = bySite.get(s.siteId) ?? { siteId: s.siteId, siteName: s.siteName, network: s.network, CHR: 0, HC: 0, total: 0 };
    const net = byNetwork.get(s.network) ?? { CHR: 0, HC: 0, total: 0 };
    row.total++;
    net.total++;
    if (s.cohort) {
      row[s.cohort]++;
      net[s.cohort]++;
    }
    bySite.set(s.siteId, row);
    byNetwork.set(s.network, net);
  }
  const chr = subjects.filter((s) => s.cohort === "CHR").length;
  const hc = subjects.filter((s) => s.cohort === "HC").length;
  const sites = [...bySite.values()].sort((a, b) => a.network.localeCompare(b.network) || b.total - a.total);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Subjects" value={subjects.length} href="/subjects" />
        <Stat label="CHR" value={chr} href="/subjects?cohort=CHR" />
        <Stat label="HC" value={hc} href="/subjects?cohort=HC" />
        {[...byNetwork].map(([n, c]) => (
          <Stat key={n} label={n} value={c.total} href={`/subjects?network=${n}`} sub={`${c.CHR} CHR · ${c.HC} HC`} />
        ))}
        {marks && (
          <Stat
            label="Flagged for review"
            value={subjects.filter((s) => marks.flags[s.id]).length}
            href="/subjects?mark=flagged"
          />
        )}
      </div>

      {marks && <FeaturedSubjects subjects={subjects} marks={marks} />}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Subjects by site</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="py-2 pr-3 font-medium">Site</th>
                <th className="py-2 pr-3 font-medium">Network</th>
                <th className="py-2 pr-3 text-right font-medium">CHR</th>
                <th className="py-2 pr-3 text-right font-medium">HC</th>
                <th className="py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {sites.map((s) => (
                <tr key={s.siteId} className="hover:bg-muted/40">
                  <td className="py-1.5 pr-3">
                    <Link href={`/subjects?site=${s.siteId}`} className="hover:underline">
                      <span className="font-mono">{s.siteId}</span> · {s.siteName}
                    </Link>
                  </td>
                  <td className="py-1.5 pr-3 text-muted-foreground">{s.network}</td>
                  <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{s.CHR}</td>
                  <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{s.HC}</td>
                  <td className="py-1.5 text-right font-mono font-medium tabular-nums">{s.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

/** Examples that people picked, newest first. Nothing if there are none. */
function FeaturedSubjects({ subjects, marks }: { subjects: SubjectSummary[]; marks: Marks }) {
  const byId = new Map(subjects.map((s) => [s.id, s]));
  const featured = Object.entries(marks.featured).flatMap(([id, f]) => {
    const subject = byId.get(id);
    return subject ? [{ subject, ...f }] : [];
  });
  if (featured.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-base font-medium">Featured subjects</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {featured.map(({ subject: s, caption, path, by }) => (
          <li key={s.id}>
            <Item asChild variant="outline" className="h-full items-start">
              <Link href={path} title={`Featured by ${by}`}>
                <ItemMedia variant="icon">
                  <Star className="fill-current" aria-hidden />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle className="line-clamp-2">{caption}</ItemTitle>
                  <ItemDescription>
                    <span className="font-mono">{s.id}</span> · {[s.siteName, s.cohort].filter(Boolean).join(" · ")}
                  </ItemDescription>
                </ItemContent>
              </Link>
            </Item>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Stat({ label, value, href, sub }: { label: string; value: number; href: string; sub?: string }) {
  return (
    <Link href={href}>
      <Card className="transition-colors hover:bg-muted/40">
        <CardHeader className="pb-1">
          <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-semibold tabular-nums">{value.toLocaleString()}</div>
          {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
        </CardContent>
      </Card>
    </Link>
  );
}
