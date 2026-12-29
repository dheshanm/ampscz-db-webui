import { type ReactNode, Suspense } from "react";
import { SkeletonSwitch } from "@/components/explore/skeleton-switch";
import { FormSummarySkeleton } from "@/components/form-view/form-summary-skeleton";
import { SubjectId } from "@/components/subject/subject-id";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EQUIVALENCE_TABLES } from "@/lib/medication-equivalents";
import { SUBJECT_VIEWS } from "@/lib/subject-views";
import { cn } from "@/lib/utils";

/**
 * Suspense fallbacks shaped like the page they stand in for, so the layout
 * doesn't jump. What is known without data (labels, subject ID) is real text.
 */

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Uneven but fixed widths: random ones would differ between server and client. */
const WIDTHS = ["72%", "54%", "88%", "63%", "79%", "46%", "67%"];
const widthOf = (i: number) => ({ width: WIDTHS[i % WIDTHS.length] });

function Loading({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div role="status">
      <span className="sr-only">Loading…</span>
      <div aria-hidden className={className}>
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- subject pages */

/** Mirrors SubjectBar, in the app header. */
export function SubjectBarSkeleton() {
  return (
    <div aria-hidden className="flex items-center gap-2 whitespace-nowrap">
      <span className="font-mono text-base font-semibold tracking-tight">
        {/* The URL is unknown while the shell is prerendered, but not on navigation. */}
        <Suspense fallback={<Skeleton className="h-5 w-18" />}>
          <SubjectId />
        </Suspense>
      </span>
      <Skeleton className="hidden h-5 w-16 rounded-full @min-[54rem]/header:block" />
      <Skeleton className="hidden h-5 w-9 rounded-full @min-[54rem]/header:block @min-[62rem]/header:w-24" />
      <Skeleton className="h-5 w-11 rounded-full" />
      <Skeleton className="size-7" />
      <Skeleton className="hidden size-7 @min-[26rem]/header:block" />
      <Skeleton className="size-7" />
      <div className="ml-auto flex items-center gap-1">
        <Skeleton className="mr-2 hidden h-4 w-20 @min-[46rem]/header:block @min-[72rem]/header:w-44" />
        <Skeleton className="h-7 w-9 @min-[36rem]/header:w-15" />
        <Skeleton className="h-7 w-9 @min-[36rem]/header:w-15" />
      </div>
    </div>
  );
}

/** Mirrors SubjectTabs. */
function SubjectTabsSkeleton({ activeView, children }: { activeView: string; children?: ReactNode }) {
  return (
    <div className="mb-4 space-y-3">
      {SUBJECT_VIEWS.length > 1 && (
        <div className="flex gap-1 border-b">
          {SUBJECT_VIEWS.map((v) => (
            <span
              key={v.key}
              className={cn(
                "-mb-px border-b-2 px-3 py-1.5 text-sm",
                v.key === activeView ? "border-primary font-medium" : "border-transparent text-muted-foreground",
              )}
            >
              {v.label}
            </span>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}

export function MedicationsSkeleton() {
  const cols = { gridTemplateColumns: "24rem minmax(0,1fr)" };
  // [left, width] in % of the track
  const bars = [
    [4, 38],
    [22, 61],
    [0, 27],
    [35, 24],
    [48, 52],
    [10, 70],
    [58, 20],
  ];
  return (
    <Loading>
      <SubjectTabsSkeleton activeView="medications" />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-muted/30 px-3 py-2">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-6 w-56" />
        </div>

        <div className="rounded-lg border">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-muted/50 px-3 py-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-20" />
            {range(5).map((i) => (
              <Skeleton key={i} className="h-6 w-16" />
            ))}
          </div>
          <div className="grid divide-y lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {range(2).map((i) => (
              <div key={i} className="px-3 py-2">
                <div className="space-y-3">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-36" />
                  {range(2).map((j) => (
                    <div key={j} className="grid grid-cols-4 justify-items-end gap-3">
                      <Skeleton className="h-3 w-16 justify-self-start" />
                      {range(j === 0 ? 3 : 2).map((k) => (
                        <Skeleton key={k} className="h-4 w-14" />
                      ))}
                    </div>
                  ))}
                </div>
                <div className="h-5" />
              </div>
            ))}
          </div>
          <div className="border-t px-3 py-2">
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {range(5).map((i) => (
            <Skeleton key={i} className="h-6 w-28" />
          ))}
        </div>

        <div className="overflow-hidden rounded-lg border">
          <div className="min-w-[900px]">
            {range(5).map((i) => (
              <div key={i} className="grid h-7 items-center border-b" style={cols}>
                <Skeleton className="mx-3 h-3 w-16" />
                <div className="mx-2 flex justify-between">
                  {range(8).map((j) => (
                    <Skeleton key={j} className="h-3 w-10" />
                  ))}
                </div>
              </div>
            ))}
            <div className="h-6 bg-muted/50" />
            {bars.map(([left, width], i) => (
              <div key={i} className="grid border-t" style={cols}>
                <div className="flex items-center gap-2 px-3">
                  <Skeleton className="size-2 shrink-0 rounded-sm" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <Skeleton className="h-3.5" style={widthOf(i)} />
                    <Skeleton className="h-2.5 w-1/3" />
                  </div>
                  <Skeleton className="h-3 w-12" />
                  <Skeleton className="h-3 w-9" />
                </div>
                <div className="relative mx-2 h-10">
                  <Skeleton className="absolute top-3.5 h-3.5" style={{ left: `${left}%`, width: `${width}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Loading>
  );
}

export function RecordGridSkeleton() {
  const columns = range(14);
  return (
    <Loading>
      <SubjectTabsSkeleton activeView="records" />
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-4">
          {range(4).map((i) => (
            <Skeleton key={i} className="h-4 w-20" />
          ))}
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="overflow-hidden rounded-lg border">
          {range(20).map((i) => (
            <div key={i} className={cn("flex items-center gap-1 border-b", i === 0 ? "h-12" : "h-[29px]")}>
              <div className="w-72 shrink-0 px-3">
                <Skeleton className="h-3" style={widthOf(i)} />
              </div>
              {columns.map((j) =>
                // Not every form is recorded at every event.
                i === 0 || (i * 5 + j * 3) % 7 < 3 ? (
                  <Skeleton key={j} className="h-6 w-9 shrink-0 rounded-sm" />
                ) : (
                  <div key={j} className="w-9 shrink-0" />
                ),
              )}
            </div>
          ))}
        </div>
      </div>
    </Loading>
  );
}

export function FormSkeleton() {
  return (
    <Loading>
      <SubjectTabsSkeleton activeView="records">
        <div className="flex gap-1 overflow-hidden pb-1">
          {range(10).map((i) => (
            <Skeleton key={i} className="h-[26px] w-24 shrink-0" />
          ))}
        </div>
      </SubjectTabsSkeleton>
      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="hidden space-y-3 px-2 pt-1 lg:block">
          {range(16).map((i) => (
            <Skeleton key={i} className="h-4" style={widthOf(i)} />
          ))}
        </div>
        <div className="min-w-0 space-y-3">
          <div className="flex items-end gap-3">
            <TitleSkeleton />
            <Skeleton className="ml-auto h-7 w-28" />
            <Skeleton className="h-7 w-16" />
          </div>
          {/* Which form it is only becomes known with the URL. */}
          <Suspense>
            <FormSummarySkeleton />
          </Suspense>
          <Skeleton className="h-10" />
          <div className="divide-y rounded-lg border">
            {range(9).map((i) => (
              <div key={i} className="grid gap-4 p-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Skeleton className="h-4" style={widthOf(i)} />
                  <Skeleton className="h-3 w-32" />
                </div>
                <Skeleton className="h-8 w-3/5" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Loading>
  );
}

export function DiagnosesSkeleton() {
  return (
    <Loading>
      <SubjectTabsSkeleton activeView="diagnoses" />
      <div className="mb-2 flex items-center gap-4">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Rows columns={["Diagnosis", null, null, null]} rows={8} />
    </Loading>
  );
}

export function PsychsSkeleton() {
  return (
    <Loading>
      <SubjectTabsSkeleton activeView="psychs" />
      <div className="mb-2 flex items-center gap-4">
        <Skeleton className="h-6 w-20" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Rows columns={["Past month", ...range(7).map(() => null)]} rows={14} />
    </Loading>
  );
}

export function LongitudinalSkeleton() {
  return (
    <Loading>
      <SubjectTabsSkeleton activeView="records" />
      <div className="mb-3 flex items-end gap-3">
        <TitleSkeleton />
        <Skeleton className="ml-auto h-7 w-16" />
      </div>
      <Rows columns={range(8).map(() => null)} rows={12} />
    </Loading>
  );
}

function TitleSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-6 w-64" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </div>
  );
}

/* --------------------------------------------------------------- other pages */

/** Mirrors PageTitle, in the app header. */
export function PageTitleSkeleton() {
  return <Skeleton className="h-5 w-48 max-w-full" />;
}

/** A table with its real column headers, where they are known (null = unknown). */
function Rows({ columns, rows }: { columns: (string | null)[]; rows: number }) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <table className="w-full table-fixed text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>
            {columns.map((c, j) => (
              <th key={j} className="px-3 py-2 font-medium">
                {c ?? <Skeleton className="h-4 w-16" />}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {range(rows).map((i) => (
            <tr key={i}>
              {columns.map((_, j) => (
                <td key={j} className="px-3 py-2">
                  <Skeleton className="h-4" style={widthOf(i + j * 2)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Row of filter controls, as in SubjectFilters and ExploreControls. */
function Controls({ widths }: { widths: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {widths.map((w, i) => (
        <Skeleton key={i} className={cn("h-8", w)} />
      ))}
    </div>
  );
}

export function SubjectsSkeleton() {
  return (
    <Loading className="space-y-3">
      <Controls widths={["w-48", "w-44", "w-44", "w-44", "w-44"]} />
      <Skeleton className="h-5 w-40" />
      <Rows columns={["Subject", "Network", "Site", "Cohort", "Flag, notes", "Form records", "Last source update"]} rows={18} />
    </Loading>
  );
}

export function FormsSkeleton() {
  return (
    <Loading>
      <Rows columns={["Form", "Variables", "Records", "Subjects"]} rows={18} />
    </Loading>
  );
}

export function EquivalentsSkeleton() {
  return (
    <Loading className="space-y-4">
      <div className="flex gap-6 border-b px-3 py-2">
        {EQUIVALENCE_TABLES.map((t) => (
          <Skeleton key={t.id} className="h-5 w-36" />
        ))}
      </div>
      <TitleSkeleton />
      <div className="space-y-2">
        <Skeleton className="h-4 w-96 max-w-full" />
        <Skeleton className="h-4 w-md max-w-full" />
      </div>
      <Controls widths={["w-44", "w-96", "w-32", "w-36"]} />
      <Rows
        columns={["Drug", "Subjects", "Entries", "Value used", "1 mg equals", "Status", "Source", "Other sources"]}
        rows={18}
      />
    </Loading>
  );
}

export function FormDetailSkeleton() {
  return (
    <Loading className="space-y-6">
      <Skeleton className="h-5 w-80 max-w-full" />
      <div className="grid max-w-2xl gap-1">
        <h2 className="mb-1 text-sm font-medium">Records per timepoint</h2>
        {range(8).map((i) => (
          <div key={i} className="grid h-4 grid-cols-[9rem_1fr_4rem] items-center gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3" style={widthOf(i)} />
            <Skeleton className="ml-auto h-3 w-8" />
          </div>
        ))}
      </div>
      <div>
        <h2 className="mb-2 text-sm font-medium">Variables</h2>
        <Rows columns={["Variable", "Type", "Label"]} rows={10} />
      </div>
    </Loading>
  );
}

export function OverviewSkeleton() {
  return (
    <Loading className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {range(5).map((i) => (
          <Card key={i}>
            <CardHeader className="pb-1">
              <Skeleton className="h-4 w-20" />
            </CardHeader>
            <CardContent>
              {/* As high as the cards of the networks, which have a second line */}
              <Skeleton className="mb-4 h-9 w-24" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Subjects by site</CardTitle>
        </CardHeader>
        <CardContent>
          <Rows columns={["Site", "Network", "CHR", "HC", "Total"]} rows={12} />
        </CardContent>
      </Card>
    </Loading>
  );
}

export function ExploreSkeleton() {
  const chart = (
    <Loading className="space-y-4">
      <Controls widths={["w-72", "w-48", "w-32", "w-36", "w-40"]} />
      <Chart />
    </Loading>
  );
  return (
    <Suspense fallback={chart}>
      <SkeletonSwitch chart={chart} start={<ExploreStartSkeleton />} />
    </Suspense>
  );
}

function ExploreStartSkeleton() {
  return (
    <Loading className="space-y-4">
      <Controls widths={["w-72"]} />
      <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="space-y-2">
          <h2 className="text-sm font-medium">Forms</h2>
          <Skeleton className="h-8" />
          <div className="space-y-3 rounded-lg border p-3">
            {range(14).map((i) => (
              <Skeleton key={i} className="h-4" style={widthOf(i)} />
            ))}
          </div>
        </div>
        <div className="grid content-start gap-3 sm:grid-cols-2">
          {range(4).map((i) => (
            <Skeleton key={i} className="h-18 rounded-lg" />
          ))}
        </div>
      </div>
    </Loading>
  );
}

/** The list of records behind a bar. */
export function RecordsSkeleton() {
  return (
    <Loading className="space-y-2 p-3">
      <Skeleton className="h-5 w-56" />
      {range(6).map((i) => (
        <Skeleton key={i} className="h-4" style={widthOf(i)} />
      ))}
    </Loading>
  );
}

export function ChartSkeleton() {
  return (
    <Loading>
      <Chart />
    </Loading>
  );
}

function Chart() {
  const heights = [18, 34, 52, 78, 96, 88, 69, 47, 38, 24, 15, 9];
  return (
    <div className="flex h-80 items-end gap-2 rounded-lg border p-4">
      {heights.map((h, i) => (
        <Skeleton key={i} className="flex-1 rounded-b-none" style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}
