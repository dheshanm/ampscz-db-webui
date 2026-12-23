"use client";

import { Bar, BarChart, CartesianGrid, ReferenceArea, XAxis, YAxis } from "recharts";
import { useExploreParams } from "@/components/explore/use-explore-params";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { type Distribution, MISSING, total, UNREADABLE } from "@/lib/explore-analysis";
import { MAX_COLORS } from "@/lib/explore-groups";
import { cn } from "@/lib/utils";
import { CLICKABLE_CHART, CountTable, Empty, fmtPct, Legend, pct, PickButton, StatsTable, TooltipBox } from "./chart-parts";
import { DateHistogram } from "./date-histogram";

export function DistributionView({ distribution: d }: { distribution: Distribution }) {
  if (total(d.n) === 0) return <Empty />;
  if (d.kind === "date") return <DateHistogram d={d} />;
  if (d.kind === "categorical") return <Categorical d={d} />;
  if (d.kind === "numeric") return <Numeric d={d} />;
  return <TextTable d={d} />;
}

/* ------------------------------------------------------------------ categorical */

type CategoricalDistribution = Extract<Distribution, { kind: "categorical" }>;
type Category = CategoricalDistribution["categories"][number];

function Categorical({ d }: { d: CategoricalDistribution }) {
  const { bar, focus, pick } = useExploreParams();
  const single = d.groups.length === 1;
  const note = d.multi
    ? "Checkbox: a record can select several options, so percentages can sum past 100%."
    : single
      ? null
      : "Bars show % of records within each group, so groups of different size compare fairly.";

  if (d.tooMany) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">
          {d.groups.length} groups: shown as a table (shading = % within group). Click a count for its records.
        </p>
        <CategoricalTable d={d} heat />
      </div>
    );
  }

  const focused = d.groups.some((g) => g.key === focus);
  const share = (c: Category, g: string) => pct(c.counts[g] ?? 0, d.n[g] ?? 0);
  const labels = new Map(d.categories.map((c) => [c.code, c.label]));
  const barSize = Math.max(8, Math.min(22, 60 / d.groups.length));
  const height = Math.max(140, d.categories.length * (d.groups.length * (barSize + 2) + 14) + 40);

  return (
    <div className="space-y-3">
      <Legend groups={d.groups} n={d.n} />
      <ChartContainer config={{}} className={CLICKABLE_CHART} style={{ height }}>
        <BarChart
          data={d.categories}
          layout="vertical"
          margin={{ left: 8, right: 24, top: 4, bottom: 4 }}
          barGap={2}
          barCategoryGap={10}
          className="cursor-pointer"
          onClick={({ activeLabel }) => {
            const c = d.categories.find((x) => x.code === String(activeLabel));
            if (c && total(c.counts)) pick(c.code);
          }}
        >
          <CartesianGrid horizontal={false} stroke="var(--viz-grid)" />
          {bar && labels.has(bar) && <ReferenceArea y1={bar} y2={bar} fill="var(--viz-context)" fillOpacity={0.5} />}
          <XAxis
            type="number"
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => (single ? v.toLocaleString() : `${v}%`)}
          />
          <YAxis
            type="category"
            dataKey="code"
            width={220}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11 }}
            interval={0}
            tickFormatter={(code: string) => {
              const v = labels.get(code) ?? code;
              return v.length > 34 ? `${v.slice(0, 33)}…` : v;
            }}
          />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.5 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const c = payload[0].payload as Category;
              return (
                <TooltipBox
                  title={`${c.label} (${c.code})`}
                  rows={d.groups.map((g) => ({
                    label: single ? "Records" : g.label,
                    value: `${(c.counts[g.key] ?? 0).toLocaleString()} · ${fmtPct(share(c, g.key))}`,
                    color: single ? undefined : g.color,
                    strong: g.key === focus,
                  }))}
                  hint="Click for the records"
                />
              );
            }}
          />
          {d.groups.map((g) => (
            <Bar
              key={g.key}
              dataKey={(c: Category) => (single ? (c.counts[g.key] ?? 0) : share(c, g.key))}
              name={g.label}
              fill={g.color}
              fillOpacity={focused && g.key !== focus ? 0.2 : 1}
              radius={[0, 4, 4, 0]}
              barSize={barSize}
              isAnimationActive={false}
              onClick={(entry, _, e) => {
                e.stopPropagation();
                pick((entry.payload as Category).code, single ? undefined : g.key);
              }}
            />
          ))}
        </BarChart>
      </ChartContainer>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      <details className="text-sm">
        <summary className="w-fit cursor-pointer text-xs text-muted-foreground">Table view</summary>
        <div className="mt-2">
          <CategoricalTable d={d} />
        </div>
      </details>
    </div>
  );
}

function CategoricalTable({ d, heat }: { d: CategoricalDistribution; heat?: boolean }) {
  const single = d.groups.length === 1;
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-xs">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="px-2 py-1.5 text-left font-medium">Choice</th>
            {d.groups.map((g) => (
              <th key={g.key} className="px-2 py-1.5 text-right font-medium whitespace-nowrap">
                {g.label}
                <div className="font-normal">n={(d.n[g.key] ?? 0).toLocaleString()}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {d.categories.map((c) => (
            <tr key={c.code}>
              <td className={cn("px-2 py-1", c.extra && "text-amber-700 dark:text-amber-400")}>
                <code className="mr-1.5 text-muted-foreground">{c.code}</code>
                {c.label}
              </td>
              {d.groups.map((g) => {
                const n = c.counts[g.key] ?? 0;
                const p = pct(n, d.n[g.key] ?? 0);
                return (
                  <td
                    key={g.key}
                    className="px-2 py-1 text-right font-mono tabular-nums"
                    style={
                      heat
                        ? {
                            background: `color-mix(in oklab, var(--viz-seq-high) ${Math.round(Math.min(p, 100) * 0.85)}%, var(--viz-surface))`,
                            color: p > 55 ? "var(--viz-surface)" : undefined,
                          }
                        : undefined
                    }
                    title={`${n} of ${d.n[g.key] ?? 0}`}
                  >
                    {n ? (
                      <PickButton bar={c.code} group={single ? undefined : g.key}>
                        {n.toLocaleString()} <span className="opacity-70">({fmtPct(p)})</span>
                      </PickButton>
                    ) : (
                      <span className="opacity-60">0</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ numeric */

type NumericDistribution = Extract<Distribution, { kind: "numeric" }>;

function Numeric({ d }: { d: NumericDistribution }) {
  const facets = d.groups.length > 1 && d.groups.length <= MAX_COLORS + 1 && !d.tooMany;
  const excluded = total(d.excluded);

  return (
    <div className="space-y-4">
      {facets ? (
        <div className="grid gap-4 md:grid-cols-2">
          {d.groups.map((g) => (
            <div key={g.key}>
              <div className="mb-1 flex items-center gap-1.5 text-xs font-medium">
                <span className="size-2.5 rounded-sm" style={{ background: g.color }} />
                {g.label}
                <span className="font-normal text-muted-foreground">n={(d.stats[g.key]?.n ?? 0).toLocaleString()}</span>
              </div>
              <Histogram bins={d.bins} group={g.key} color={g.color} height={160} />
            </div>
          ))}
        </div>
      ) : (
        <>
          {d.groups.length > 1 && (
            <p className="text-xs text-muted-foreground">
              {d.groups.length} groups: histogram shows all groups combined; per-group summaries below.
            </p>
          )}
          <Histogram bins={d.bins} color="var(--viz-1)" height={260} />
        </>
      )}
      {(excluded > 0 || d.unreadable > 0) && (
        <p className="text-xs text-muted-foreground">
          {excluded > 0 && (
            <>
              <PickButton bar={MISSING}>{excluded.toLocaleString()} values</PickButton> coded −3 / −9 / −99 / 999
              (missing-data and sentinel codes) were excluded. Use “Include sentinel codes” above to show them.{" "}
            </>
          )}
          {d.unreadable > 0 && (
            <>
              <PickButton bar={UNREADABLE}>{d.unreadable.toLocaleString()} values</PickButton> aren’t numbers.
            </>
          )}
        </p>
      )}
      <StatsTable groups={d.groups} stats={d.stats} excluded={d.excluded} />
      <CountTable heading="Value" bars={d.bins} groups={d.groups} />
    </div>
  );
}

function Histogram({
  bins,
  group,
  color,
  height,
}: {
  bins: NumericDistribution["bins"];
  /** All groups if absent. */
  group?: string;
  color: string;
  height: number;
}) {
  const params = useExploreParams();
  const labels = new Map(bins.map((b) => [b.key, b.label]));
  const count = (b: NumericDistribution["bins"][number]) => (group ? (b.counts[group] ?? 0) : total(b.counts));
  const picked = params.bar && labels.has(params.bar) && (!params.group || params.group === group) ? params.bar : null;
  return (
    <ChartContainer config={{}} className={CLICKABLE_CHART} style={{ height }}>
      <BarChart
        data={bins}
        margin={{ left: 0, right: 8, top: 4, bottom: 0 }}
        barCategoryGap={1}
        className="cursor-pointer"
        onClick={({ activeLabel }) => {
          const b = bins.find((x) => x.key === String(activeLabel));
          if (b && count(b)) params.pick(b.key, group);
        }}
      >
        <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
        {picked && <ReferenceArea x1={picked} x2={picked} fill="var(--viz-context)" fillOpacity={0.5} />}
        <XAxis
          dataKey="key"
          tickFormatter={(k: string) => labels.get(k) ?? k}
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 10 }}
          interval="preserveStartEnd"
          minTickGap={12}
        />
        <YAxis tickLine={false} axisLine={false} width={40} tick={{ fontSize: 10 }} allowDecimals={false} />
        <ChartTooltip
          cursor={{ fill: "var(--muted)", opacity: 0.5 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const b = payload[0].payload as NumericDistribution["bins"][number];
            return (
              <TooltipBox
                title={b.label}
                rows={[{ label: "Records", value: count(b).toLocaleString() }]}
                hint="Click for the records"
              />
            );
          }}
        />
        <Bar dataKey={count} name="Records" fill={color} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

/* ------------------------------------------------------------------ text */

function TextTable({ d }: { d: Extract<Distribution, { kind: "text" }> }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Free-text variable: {d.distinct.toLocaleString()} distinct values; top {d.top.length} shown.
      </p>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-xs">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-2 py-1.5 text-left font-medium">Value</th>
              {d.groups.map((g) => (
                <th key={g.key} className="px-2 py-1.5 text-right font-medium">
                  {g.key === "All" ? "Records" : g.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {d.top.map((t) => (
              <tr key={t.value}>
                <td className="max-w-md truncate px-2 py-1" title={t.value}>
                  {t.value}
                </td>
                {d.groups.map((g) => (
                  <td key={g.key} className="px-2 py-1 text-right font-mono tabular-nums">
                    {t.counts[g.key] ?? 0}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
