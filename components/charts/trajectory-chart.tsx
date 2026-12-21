"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import type { TrajectoryResult } from "@/lib/queries/explore";

/**
 * Spaghetti plot: thin recessive per-subject lines (a stable sample) for context,
 * medians per group on top (≤3 slots: all lines overlap, so all-pairs applies),
 * and an optional highlighted subject in the primary text ink.
 */
const MEDIAN_SLOTS = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)"];
const HIGHLIGHT = "var(--viz-text)";

export function TrajectoryChart({ result }: { result: TrajectoryResult }) {
  const { timepoints, series, medians, highlight } = result;
  if (timepoints.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        No numeric values for this variable with these filters.
      </div>
    );
  }

  const data = timepoints.map((tp, i) => {
    const row: Record<string, string | number | null> = { tp: tp.label };
    for (const s of series) row[`s:${s.subject}`] = s.values[i];
    for (const m of medians) {
      row[`m:${m.group}`] = m.values[i];
      row[`n:${m.group}`] = m.n[i];
    }
    return row;
  });
  const context = series.filter((s) => s.subject !== highlight);
  const hl = highlight ? series.find((s) => s.subject === highlight) : undefined;
  const shownMedians = medians.slice(0, MEDIAN_SLOTS.length);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {shownMedians.map((m, i) => (
          <span key={m.group} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded" style={{ background: MEDIAN_SLOTS[i] }} />
            Median{m.group !== "All" ? `: ${m.group}` : ""}
          </span>
        ))}
        {hl && (
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded" style={{ background: HIGHLIGHT }} />
            <span className="font-mono">{hl.subject}</span>
          </span>
        )}
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <span className="h-px w-4" style={{ background: "var(--viz-context)" }} />
          {context.length} sampled subjects (of {result.nSubjects.toLocaleString()} with data)
        </span>
      </div>

      <ChartContainer config={{}} className="aspect-auto h-[380px] w-full">
        <LineChart data={data} margin={{ left: 0, right: 16, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
          <XAxis dataKey="tp" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
          <YAxis tickLine={false} axisLine={false} width={44} tick={{ fontSize: 11 }} />
          <ChartTooltip
            cursor={{ stroke: "var(--viz-text-2)", strokeDasharray: "3 3" }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as Record<string, number | null>;
              return (
                <div className="min-w-44 rounded-md border bg-background px-2.5 py-1.5 text-xs shadow-md">
                  <div className="mb-1 font-medium">{label}</div>
                  {shownMedians.map((m, i) => (
                    <div key={m.group} className="flex items-center gap-2">
                      <span className="size-2 rounded-sm" style={{ background: MEDIAN_SLOTS[i] }} />
                      <span className="text-muted-foreground">Median{m.group !== "All" ? ` ${m.group}` : ""}</span>
                      <span className="ml-auto font-mono tabular-nums">
                        {row[`m:${m.group}`] ?? "—"} <span className="opacity-60">n={row[`n:${m.group}`]}</span>
                      </span>
                    </div>
                  ))}
                  {hl && (
                    <div className="flex items-center gap-2">
                      <span className="size-2 rounded-sm" style={{ background: HIGHLIGHT }} />
                      <span className="font-mono text-muted-foreground">{hl.subject}</span>
                      <span className="ml-auto font-mono tabular-nums">{row[`s:${hl.subject}`] ?? "—"}</span>
                    </div>
                  )}
                </div>
              );
            }}
          />
          {context.map((s) => (
            <Line
              key={s.subject}
              dataKey={`s:${s.subject}`}
              stroke="var(--viz-context)"
              strokeWidth={1}
              strokeOpacity={0.6}
              dot={false}
              activeDot={false}
              connectNulls
              isAnimationActive={false}
            />
          ))}
          {shownMedians.map((m, i) => (
            <Line
              key={m.group}
              dataKey={`m:${m.group}`}
              stroke={MEDIAN_SLOTS[i]}
              strokeWidth={2.5}
              dot={{ r: 4, fill: MEDIAN_SLOTS[i], stroke: "var(--viz-surface)", strokeWidth: 2 }}
              activeDot={{ r: 5 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
          {hl && (
            <Line
              dataKey={`s:${hl.subject}`}
              stroke={HIGHLIGHT}
              strokeWidth={2}
              dot={{ r: 4, fill: HIGHLIGHT, stroke: "var(--viz-surface)", strokeWidth: 2 }}
              connectNulls
              isAnimationActive={false}
            />
          )}
        </LineChart>
      </ChartContainer>
      <p className="text-xs text-muted-foreground">
        X-axis is the timepoint (CHR and HC arms aligned). Medians use every subject with data; grey lines are a fixed
        sample for context.
        {result.excluded > 0 &&
          ` ${result.excluded.toLocaleString()} values coded −3 / −9 / −99 / 999 (missing-data and sentinel codes) were excluded.`}
      </p>
    </div>
  );
}
