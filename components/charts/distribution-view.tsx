"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { eventLabel, parseEvent } from "@/lib/events";
import type { Distribution, DistributionResult } from "@/lib/queries/explore";
import type { Summary } from "@/lib/stats";
import { cn } from "@/lib/utils";

/** Categorical slots in fixed order (never cycled); >8 groups switch to a table/heatmap. */
const SLOTS = Array.from({ length: 8 }, (_, i) => `var(--viz-${i + 1})`);
const MAX_SERIES = 8;
const MAX_MULTIPLES = 8;

const groupLabel = (g: string) => (/_arm_\d+$/.test(g) ? `${eventLabel(g)} ${parseEvent(g).cohort ?? ""}`.trim() : g);
const pct = (n: number, d: number) => (d ? (100 * n) / d : 0);
const fmtPct = (v: number) => `${v.toFixed(v < 10 ? 1 : 0)}%`;
const fmtNum = (v: number | undefined) =>
  v === undefined || Number.isNaN(v) ? "—" : Math.abs(v) >= 1000 || Number.isInteger(v) ? v.toLocaleString() : v.toFixed(2);

export function DistributionView({ result }: { result: DistributionResult }) {
  const d = result.distribution;
  const total = Object.values(d.n).reduce((a, b) => a + b, 0);
  if (total === 0) return <Empty />;
  if (d.kind === "categorical") return <Categorical d={d} />;
  if (d.kind === "numeric") return <Numeric d={d} />;
  return <TextTable d={d} />;
}

function Empty() {
  return (
    <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
      No values match these filters.
    </div>
  );
}

function Legend({ groups, n }: { groups: string[]; n: Record<string, number> }) {
  if (groups.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {groups.map((g, i) => (
        <span key={g} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: SLOTS[i] }} />
          <span className="text-foreground">{groupLabel(g)}</span>
          <span className="text-muted-foreground">n={n[g]?.toLocaleString() ?? 0}</span>
        </span>
      ))}
    </div>
  );
}

function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="min-w-40 rounded-md border bg-background px-2.5 py-1.5 text-xs shadow-md">
      <div className="mb-1 font-medium">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2">
          {r.color && <span className="size-2 rounded-sm" style={{ background: r.color }} />}
          <span className="text-muted-foreground">{r.label}</span>
          <span className="ml-auto font-mono tabular-nums">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ categorical */

function Categorical({ d }: { d: Extract<Distribution, { kind: "categorical" }> }) {
  const single = d.groups.length === 1;
  const denom = (g: string) => d.n[g] ?? 0;
  const note = d.multi
    ? "Checkbox: a record can select several options, so percentages can sum past 100%."
    : single
      ? null
      : "Bars show % of records within each group, so groups of different size compare fairly.";

  if (d.groups.length > MAX_SERIES) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">
          {d.groups.length} groups: shown as a table (shading = % within group).
        </p>
        <CategoricalTable d={d} heat />
      </div>
    );
  }

  const data = d.categories.map((c) => {
    const row: Record<string, string | number> = { label: `${c.label}`, code: c.code };
    for (const g of d.groups) {
      row[g] = single ? (c.counts[g] ?? 0) : pct(c.counts[g] ?? 0, denom(g));
      row[`${g}__n`] = c.counts[g] ?? 0;
    }
    return row;
  });
  const barSize = Math.max(8, Math.min(22, 60 / d.groups.length));
  const height = Math.max(140, d.categories.length * (d.groups.length * (barSize + 2) + 14) + 40);

  return (
    <div className="space-y-3">
      <Legend groups={d.groups} n={d.n} />
      <ChartContainer config={{}} className="aspect-auto w-full" style={{ height }}>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }} barGap={2} barCategoryGap={10}>
          <CartesianGrid horizontal={false} stroke="var(--viz-grid)" />
          <XAxis
            type="number"
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => (single ? v.toLocaleString() : `${v}%`)}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={220}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11 }}
            tickFormatter={(v: string) => (v.length > 34 ? `${v.slice(0, 33)}…` : v)}
          />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.5 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as Record<string, string | number>;
              return (
                <TooltipBox
                  title={`${row.label} (${row.code})`}
                  rows={d.groups.map((g, i) => {
                    const n = Number(row[`${g}__n`]);
                    return {
                      label: groupLabel(g),
                      value: `${n.toLocaleString()} · ${fmtPct(pct(n, denom(g)))}`,
                      color: d.groups.length > 1 ? SLOTS[i] : undefined,
                    };
                  })}
                />
              );
            }}
          />
          {d.groups.map((g, i) => (
            <Bar key={g} dataKey={g} fill={SLOTS[i]} radius={[0, 4, 4, 0]} barSize={barSize} isAnimationActive={false} />
          ))}
        </BarChart>
      </ChartContainer>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      <details className="text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground">Table view</summary>
        <div className="mt-2">
          <CategoricalTable d={d} />
        </div>
      </details>
    </div>
  );
}

function CategoricalTable({ d, heat }: { d: Extract<Distribution, { kind: "categorical" }>; heat?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-xs">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="px-2 py-1.5 text-left font-medium">Choice</th>
            {d.groups.map((g) => (
              <th key={g} className="px-2 py-1.5 text-right font-medium whitespace-nowrap">
                {groupLabel(g)}
                <div className="font-normal">n={d.n[g]?.toLocaleString()}</div>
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
                const n = c.counts[g] ?? 0;
                const p = pct(n, d.n[g] ?? 0);
                return (
                  <td
                    key={g}
                    className="px-2 py-1 text-right font-mono tabular-nums"
                    style={
                      heat
                        ? {
                            background: `color-mix(in oklab, var(--viz-seq-high) ${Math.round(Math.min(p, 100) * 0.85)}%, var(--viz-surface))`,
                            color: p > 55 ? "var(--viz-surface)" : undefined,
                          }
                        : undefined
                    }
                    title={`${n} of ${d.n[g] ?? 0}`}
                  >
                    {n.toLocaleString()} <span className="opacity-70">({fmtPct(p)})</span>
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

function Numeric({ d }: { d: Extract<Distribution, { kind: "numeric" }> }) {
  const facets = d.groups.length > 1 && d.groups.length <= MAX_MULTIPLES;
  const excludedTotal = Object.values(d.excluded).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-4">
      {facets ? (
        <div className="grid gap-4 md:grid-cols-2">
          {d.groups.map((g) => (
            <div key={g}>
              <div className="mb-1 text-xs font-medium">
                {groupLabel(g)} <span className="font-normal text-muted-foreground">n={d.stats[g]?.n ?? 0}</span>
              </div>
              <Histogram bins={d.bins} group={g} height={160} />
            </div>
          ))}
        </div>
      ) : (
        <>
          {d.groups.length > MAX_MULTIPLES && (
            <p className="text-xs text-muted-foreground">
              {d.groups.length} groups: histogram shows all groups combined; per-group summaries below.
            </p>
          )}
          <Histogram bins={d.bins} group={null} height={260} />
        </>
      )}
      {excludedTotal > 0 && (
        <p className="text-xs text-muted-foreground">
          {excludedTotal.toLocaleString()} values coded −3 / −9 / −99 / 999 (missing-data and sentinel codes) were
          excluded. Use “Include sentinel codes” above to show them.
        </p>
      )}
      <StatsTable groups={d.groups} stats={d.stats} excluded={d.excluded} />
    </div>
  );
}

function Histogram({
  bins,
  group,
  height,
}: {
  bins: Extract<Distribution, { kind: "numeric" }>["bins"];
  group: string | null;
  height: number;
}) {
  const data = bins.map((b) => ({
    label: b.label,
    n: group ? (b.counts[group] ?? 0) : Object.values(b.counts).reduce((a, c) => a + c, 0),
  }));
  return (
    <ChartContainer config={{}} className="aspect-auto w-full" style={{ height }}>
      <BarChart data={data} margin={{ left: 0, right: 8, top: 4, bottom: 0 }} barCategoryGap={1}>
        <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} interval="preserveStartEnd" minTickGap={12} />
        <YAxis tickLine={false} axisLine={false} width={40} tick={{ fontSize: 10 }} allowDecimals={false} />
        <ChartTooltip
          cursor={{ fill: "var(--muted)", opacity: 0.5 }}
          content={({ active, payload }) =>
            active && payload?.length ? (
              <TooltipBox
                title={String(payload[0].payload.label)}
                rows={[{ label: "records", value: Number(payload[0].payload.n).toLocaleString() }]}
              />
            ) : null
          }
        />
        <Bar dataKey="n" fill="var(--viz-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

function StatsTable({
  groups,
  stats,
  excluded,
}: {
  groups: string[];
  stats: Record<string, Summary | null>;
  excluded: Record<string, number>;
}) {
  const cols: [keyof Summary, string][] = [
    ["n", "n"],
    ["mean", "Mean"],
    ["sd", "SD"],
    ["min", "Min"],
    ["q1", "Q1"],
    ["median", "Median"],
    ["q3", "Q3"],
    ["max", "Max"],
  ];
  const anyExcluded = Object.keys(excluded).length > 0;
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-xs">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="px-2 py-1.5 text-left font-medium">Group</th>
            {cols.map(([, l]) => (
              <th key={l} className="px-2 py-1.5 text-right font-medium">
                {l}
              </th>
            ))}
            {anyExcluded && <th className="px-2 py-1.5 text-right font-medium">Sentinel-coded</th>}
          </tr>
        </thead>
        <tbody className="divide-y">
          {groups.map((g) => (
            <tr key={g}>
              <td className="px-2 py-1">{groupLabel(g)}</td>
              {cols.map(([k]) => (
                <td key={k} className="px-2 py-1 text-right font-mono tabular-nums">
                  {fmtNum(stats[g]?.[k])}
                </td>
              ))}
              {anyExcluded && (
                <td className="px-2 py-1 text-right font-mono tabular-nums">{excluded[g] ?? 0}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ text */

function TextTable({ d }: { d: Extract<Distribution, { kind: "text" }> }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Free-text / date variable: {d.distinct.toLocaleString()} distinct values; top {d.top.length} shown.
      </p>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-xs">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-2 py-1.5 text-left font-medium">Value</th>
              {d.groups.map((g) => (
                <th key={g} className="px-2 py-1.5 text-right font-medium">
                  {groupLabel(g)}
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
                  <td key={g} className="px-2 py-1 text-right font-mono tabular-nums">
                    {t.counts[g] ?? 0}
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
