import type { Metadata } from "next";
import { Suspense } from "react";
import { DistributionView } from "@/components/charts/distribution-view";
import { TrajectoryChart } from "@/components/charts/trajectory-chart";
import { Browse, type BrowseVariable } from "@/components/explore/browse";
import { Coverage, OtherDates } from "@/components/explore/coverage";
import { ExploreControls } from "@/components/explore/explore-controls";
import { RecordsPanel } from "@/components/explore/records-panel";
import { RecordsTable } from "@/components/explore/records-table";
import Link from "@/components/nav/app-link";
import { Reveal } from "@/components/reveal";
import { ChartSkeleton, ExploreSkeleton, RecordsSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { isChoiceType } from "@/lib/choices";
import { canColorBy, type Field, getDictionaryFormOrder, getField, getFormFields } from "@/lib/dictionary";
import { eventLabel, parseEvent } from "@/lib/events";
import { isDateVariable } from "@/lib/explore-analysis";
import { SPLITS, type Split } from "@/lib/explore-groups";
import { humanize } from "@/lib/format";
import { type ExploreFilter, getDistribution, getTrajectory, supportsTrajectory } from "@/lib/queries/explore";
import { getFormEventCounts, getFormsSummary, getFormVariableCounts } from "@/lib/queries/forms";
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
          Chart one variable across subjects: when it was done, what was answered, how it changes. Click a bar for the
          records behind it.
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

  const controls = (
    <ExploreControls
      events={events}
      networks={networks}
      sites={sites}
      supportsTrajectory={!!field && supportsTrajectory(field)}
      numeric={!!field && !isChoiceType(field.type) && !isDateVariable(field, [])}
    />
  );

  if (!field) {
    return (
      <div className="space-y-4">
        {controls}
        {fieldName && (
          <p className="text-sm text-destructive">
            Variable <code>{fieldName}</code> is not in the data dictionary.
          </p>
        )}
        <BrowseContent form={one(sp, "form")} />
      </div>
    );
  }

  const splitParam = one(sp, "split");
  const split: Split = (SPLITS as readonly string[]).includes(splitParam ?? "") ? (splitParam as Split) : "none";
  const byName = split === "variable" ? one(sp, "by") : undefined;
  const by = byName ? await getField(byName) : null;
  const byProblem =
    byName && !by
      ? "is not in the data dictionary"
      : by && !canColorBy(by)
        ? "can’t be used as color: it needs one choice or a number per record"
        : null;
  const scope = {
    field: field.name,
    cohort: one(sp, "cohort"),
    network: one(sp, "network"),
    site: one(sp, "site"),
    keepSentinels: one(sp, "sentinels") === "keep",
  };
  const filter: ExploreFilter = {
    ...scope,
    event: one(sp, "event"),
    split,
    by: byProblem ? undefined : by?.name,
    axis: one(sp, "axis") === "day" ? "day" : "calendar",
    unit: one(sp, "unit"),
  };
  const mode = one(sp, "mode") === "trajectory" && supportsTrajectory(field) ? "trajectory" : "distribution";
  const bar = one(sp, "bar");
  const group = one(sp, "group");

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
          <Link href={routes.explore({ form: field.form })} className="text-sm text-muted-foreground hover:underline">
            Other variables of this form
          </Link>
        </div>
        {field.label && <p className="max-w-3xl text-sm text-muted-foreground">{field.label}</p>}
      </div>
      {byProblem ? (
        <p className="text-sm text-destructive">
          <code>{byName}</code> {byProblem}.
        </p>
      ) : (
        by && (
          <p className="max-w-3xl text-xs text-muted-foreground">
            Color: <span className="text-foreground">{by.label || by.name}</span> at the same visit, or the subject’s only
            answer if it was recorded once. “Not recorded” is everything else, including missing-data codes.
          </p>
        )
      )}
      <div className={DIM_WHILE_PENDING}>
        <Suspense key={JSON.stringify({ filter, mode })} fallback={<ChartSkeleton />}>
          {mode === "trajectory" ? (
            <TrajectoryResult filter={scope} highlight={one(sp, "highlight")} byCohort={!!one(sp, "byCohort")} />
          ) : (
            <DistributionResult field={field} filter={filter} />
          )}
        </Suspense>
      </div>
      {mode === "distribution" && bar && (
        <RecordsPanel>
          <Suspense key={`${bar}|${group}`} fallback={<RecordsSkeleton />}>
            <RecordsTable field={field} filter={filter} bar={bar} group={group} />
          </Suspense>
        </RecordsPanel>
      )}
    </div>
  );
}

function kindOf(f: Field): BrowseVariable["kind"] {
  if (isDateVariable(f, [])) return "Dates";
  if (isChoiceType(f.type)) return "Choices";
  if (f.type === "calc" || f.validation === "number" || f.validation === "integer") return "Numbers";
  return "Text and other";
}

async function BrowseContent({ form }: { form?: string }) {
  const [summary, order] = await Promise.all([getFormsSummary(), getDictionaryFormOrder()]);
  const byForm = new Map(summary.map((s) => [s.form, s.nRecords]));
  const forms = order
    .filter((f) => byForm.has(f) && f !== "uncategorized")
    .map((f) => ({ form: f, label: humanize(f), records: byForm.get(f)! }));
  const selected = form && order.includes(form) ? form : undefined;
  const [fields, counts] = selected
    ? await Promise.all([getFormFields(selected), getFormVariableCounts(selected)])
    : [[], {} as Record<string, number>];
  const variables = fields
    .filter((f) => f.type !== "descriptive")
    .map((f) => ({ name: f.name, label: f.label.slice(0, 200), kind: kindOf(f), records: counts[f.name] ?? 0 }));
  return <Browse forms={forms} selected={selected} variables={variables} />;
}

async function DistributionResult({ field, filter }: { field: Field; filter: ExploreFilter }) {
  const result = await getDistribution(filter);
  if (!result) return null;
  const { split, by, axis, unit, cohort, network, site } = filter;
  return (
    <div className="space-y-3">
      <Coverage coverage={result.coverage} />
      {result.distribution.kind === "date" && (
        <OtherDates
          field={field}
          params={{ split: split === "none" ? undefined : split, by, axis: axis === "day" ? axis : undefined, unit, cohort, network, site }}
        />
      )}
      <DistributionView distribution={result.distribution} />
    </div>
  );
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
