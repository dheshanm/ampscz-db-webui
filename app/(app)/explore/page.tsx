import type { Metadata } from "next";
import { Suspense } from "react";
import { DistributionView } from "@/components/charts/distribution-view";
import { TrajectoryChart } from "@/components/charts/trajectory-chart";
import { ExploreControls } from "@/components/explore/explore-controls";
import Link from "@/components/nav/app-link";
import { Reveal } from "@/components/reveal";
import { ChartSkeleton, ExploreSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { getField } from "@/lib/dictionary";
import { eventLabel, parseEvent } from "@/lib/events";
import { humanize } from "@/lib/format";
import { getDistribution, getTrajectory, SPLITS, type Split } from "@/lib/queries/explore";
import { getFormEventCounts } from "@/lib/queries/forms";
import { listSubjects } from "@/lib/queries/subjects";
import { routes } from "@/lib/routes";
import { requireUser } from "@/lib/session";
import { DIM_WHILE_PENDING } from "@/lib/utils";

export const metadata: Metadata = { title: "Explore" };

type SP = Awaited<PageProps<"/explore">["searchParams"]>;
const one = (sp: SP, k: string) => {
  const v = sp[k];
  return (Array.isArray(v) ? v[0] : v) || undefined;
};

export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Explore</h1>
        <p className="text-sm text-muted-foreground">
          Distribution of one variable across subjects, or its trajectory across timepoints.
        </p>
      </div>
      <Reveal fallback={<ExploreSkeleton />}>
        <ExploreContent searchParams={searchParams} />
      </Reveal>
    </div>
  );
}

async function ExploreContent({ searchParams }: Pick<PageProps<"/explore">, "searchParams">) {
  await requireUser();
  const sp = await searchParams;
  const fieldName = one(sp, "field");
  const field = fieldName ? await getField(fieldName) : null;

  const subjects = await listSubjects();
  const networks = [...new Set(subjects.map((s) => s.network))].sort().map((n) => ({ value: n, label: n }));
  const siteMap = new Map(subjects.map((s) => [s.siteId, { value: s.siteId, label: `${s.siteId} · ${s.siteName}`, network: s.network }]));
  const sites = [...siteMap.values()].sort((a, b) => a.value.localeCompare(b.value));
  const events = field
    ? (await getFormEventCounts(field.form)).map((e) => ({
        value: e.event,
        label: `${eventLabel(e.event)} ${parseEvent(e.event).cohort ?? ""} (${e.n})`,
      }))
    : [];
  const supportsTrajectory = !!field && field.type !== "checkbox";

  const controls = (
    <ExploreControls events={events} networks={networks} sites={sites} supportsTrajectory={supportsTrajectory} />
  );

  if (!fieldName) {
    return (
      <div className="space-y-4">
        {controls}
        <div className="rounded-lg border border-dashed p-8 text-sm text-muted-foreground">
          Pick a variable above (or press ⌘K). Examples:{" "}
          {["chrdemo_sexassigned", "chrpss_pssp1_1", "chrbprs_bprs_total"].map((f, i) => (
            <span key={f}>
              {i > 0 && ", "}
              <Link className="font-mono text-primary hover:underline" href={routes.explore({ field: f })}>
                {f}
              </Link>
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (!field) {
    return (
      <div className="space-y-4">
        {controls}
        <p className="text-sm text-destructive">
          Variable <code>{fieldName}</code> is not in the data dictionary.
        </p>
      </div>
    );
  }

  const filter = {
    field: field.name,
    event: one(sp, "event"),
    cohort: one(sp, "cohort"),
    network: one(sp, "network"),
    site: one(sp, "site"),
    keepSentinels: one(sp, "sentinels") === "keep",
  };
  const splitParam = one(sp, "split");
  const split: Split = (SPLITS as readonly string[]).includes(splitParam ?? "") ? (splitParam as Split) : "none";
  const mode = one(sp, "mode") === "trajectory" && supportsTrajectory ? "trajectory" : "distribution";

  return (
    <div className="group space-y-4">
      {controls}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-mono text-lg font-semibold">{field.name}</h2>
          <Badge variant="outline">
            {field.type}
            {field.validation ? `:${field.validation}` : ""}
          </Badge>
          <Link href={`/forms/${field.form}`} className="text-sm text-primary hover:underline">
            {humanize(field.form)}
          </Link>
        </div>
        {field.label && <p className="max-w-3xl text-sm text-muted-foreground">{field.label}</p>}
      </div>
      <div className={DIM_WHILE_PENDING}>
        <Suspense key={JSON.stringify({ filter, split, mode })} fallback={<ChartSkeleton />}>
          {mode === "trajectory" ? (
            <TrajectoryResult
              filter={{
                field: filter.field,
                cohort: filter.cohort,
                network: filter.network,
                site: filter.site,
                keepSentinels: filter.keepSentinels,
              }}
              highlight={one(sp, "highlight")} byCohort={!!one(sp, "byCohort")} />
          ) : (
            <DistributionResult filter={{ ...filter, split }} />
          )}
        </Suspense>
      </div>
    </div>
  );
}

async function DistributionResult({ filter }: { filter: Parameters<typeof getDistribution>[0] }) {
  const result = await getDistribution(filter);
  return result ? <DistributionView result={result} /> : null;
}

async function TrajectoryResult({
  filter,
  highlight,
  byCohort,
}: {
  filter: Parameters<typeof getTrajectory>[0];
  highlight?: string;
  byCohort: boolean;
}) {
  const result = await getTrajectory({ ...filter, highlight, byCohort });
  return result ? <TrajectoryChart result={result} /> : null;
}
