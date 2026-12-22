import { connection } from "next/server";
import Link from "@/components/nav/app-link";
import { Reveal } from "@/components/reveal";
import { OverviewSkeleton } from "@/components/skeletons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listSubjects } from "@/lib/queries/subjects";
import { requireUser } from "@/lib/session";

export default function OverviewPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">AMPSCZ forms data</h1>
        <p className="text-sm text-muted-foreground">
          Read-only view of <code>forms.forms</code> as loaded by the ampscz-formsdb pipeline. Press{" "}
          <kbd className="rounded border px-1 font-mono text-xs">⌘K</kbd> to jump to a subject, form or variable.
        </p>
      </div>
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
  const subjects = await listSubjects();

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
      </div>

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
