import type { Metadata } from "next";
import { Suspense } from "react";
import { CoveragePanel } from "@/components/equivalents/coverage";
import { DefectsPanel } from "@/components/equivalents/defects";
import { parseStatuses, StatusLegend, STATUS_ORDER } from "@/components/equivalents/status";
import { StatusFilter } from "@/components/equivalents/status-filter";
import { TableCard } from "@/components/equivalents/table-card";
import { Reveal } from "@/components/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { type EquivalenceStatus, EQUIVALENCE_TABLES } from "@/lib/medication-equivalents";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Dose equivalents" };

function statusCounts(): Record<EquivalenceStatus, number> {
  const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<EquivalenceStatus, number>;
  for (const t of EQUIVALENCE_TABLES) for (const e of t.entries) counts[e.status] += 1;
  return counts;
}

/**
 * The equivalence tables, as the record for review.
 *
 * Everything but the tables themselves is static: it comes from the JSON data files, not the
 * database, so the defects and coverage panels prerender. Only the table list depends on the URL
 * (the status filter) and on the session, so only that part sits inside Suspense — otherwise
 * reading `searchParams` at the top level would block prerendering the whole route, and the
 * production build would refuse it.
 */
export default function EquivalentsPage({ searchParams }: PageProps<"/equivalents">) {
  const counts = statusCounts();
  const total = EQUIVALENCE_TABLES.reduce((n, t) => n + t.entries.length, 0);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Dose equivalents</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Every factor used to convert a prescribed dose into an equivalent dose, with the source it comes from and the published
          alternatives beside it. {total} values across {EQUIVALENCE_TABLES.length} tables. This page is the record for review:
          the values are read from the same data files the pipeline and this site compute with, so nothing here can fall out of
          step with what the numbers actually use.
        </p>
        <p className="max-w-prose text-sm text-muted-foreground">
          Nothing on this page is settled by the software. Where sources disagree, the row says so and keeps the current value;
          where a value is wrong, it is flagged and still left alone. Provenance in full:{" "}
          <span className="font-mono text-xs">docs/medication-equivalents-sources.md</span>.
        </p>
      </div>

      <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {/* Plain anchors: these scroll within the page, so the app Link's navigation progress bar
            would be misleading. */}
        {EQUIVALENCE_TABLES.map((t) => (
          <a key={t.id} href={`#${t.id}`} className="text-muted-foreground underline-offset-4 hover:underline">
            {t.shortLabel}
          </a>
        ))}
        <a href="#defects" className="text-muted-foreground underline-offset-4 hover:underline">
          Known defects
        </a>
        <a href="#coverage" className="text-muted-foreground underline-offset-4 hover:underline">
          Coverage
        </a>
      </nav>

      <DefectsPanel tables={EQUIVALENCE_TABLES} />

      <div className="space-y-3 rounded-md border p-4">
        <h2 className="text-sm font-medium">What the statuses mean</h2>
        <StatusLegend counts={counts} />
        {/* useSearchParams needs its own boundary, or a production build of this route fails. */}
        <Suspense fallback={<div className="h-8" />}>
          <StatusFilter counts={counts} />
        </Suspense>
      </div>

      <Reveal fallback={<TablesSkeleton />}>
        <Tables searchParams={searchParams} />
      </Reveal>

      <CoveragePanel tables={EQUIVALENCE_TABLES} />
    </div>
  );
}

async function Tables({ searchParams }: Pick<PageProps<"/equivalents">, "searchParams">) {
  await requireUser();
  const sp = await searchParams;
  const raw = Array.isArray(sp.status) ? sp.status[0] : sp.status;
  const show = new Set(parseStatuses(raw));
  return (
    <div className="space-y-10">
      {EQUIVALENCE_TABLES.map((t) => (
        <TableCard key={t.id} table={t} show={show} />
      ))}
    </div>
  );
}

function TablesSkeleton() {
  return (
    <div className="space-y-10">
      {EQUIVALENCE_TABLES.map((t) => (
        <div key={t.id} className="space-y-3">
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ))}
    </div>
  );
}
