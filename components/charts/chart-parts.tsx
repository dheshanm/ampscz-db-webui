"use client";

import { useExploreParams } from "@/components/explore/use-explore-params";
import type { Counts } from "@/lib/explore-analysis";
import type { Group } from "@/lib/explore-groups";
import type { Summary } from "@/lib/stats";
import { cn } from "@/lib/utils";

/** Pieces shared by the charts of the Explore page. */

/** For ChartContainer. A click focuses a layer of the drawing, which would get a frame; the table view is there for keyboards. */
export const CLICKABLE_CHART = "aspect-auto w-full [&_svg_*:focus]:outline-none";

export const pct = (n: number, d: number) => (d ? (100 * n) / d : 0);
export const fmtPct = (v: number) => `${v.toFixed(v < 10 ? 1 : 0)}%`;
const fmtStat = (v: number | undefined) =>
  v === undefined || Number.isNaN(v) ? "—" : Math.abs(v) >= 1000 || Number.isInteger(v) ? v.toLocaleString() : v.toFixed(2);

export function Empty({ children = "No values match these filters." }: { children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{children}</div>
  );
}

/** Click an entry to make that group stand out, and again to go back. */
export function Legend({ groups, n }: { groups: Group[]; n: Counts }) {
  const { focus, setFocus } = useExploreParams();
  if (groups.length < 2) return null;
  const focused = groups.some((g) => g.key === focus);
  return (
    <div className="flex flex-wrap gap-x-1 gap-y-0.5 text-xs">
      {groups.map((g) => (
        <button
          key={g.key}
          type="button"
          aria-pressed={focus === g.key}
          onClick={() => setFocus(focus === g.key ? null : g.key)}
          className={cn(
            "flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 hover:bg-muted",
            focused && (focus === g.key ? "bg-muted" : "opacity-50"),
          )}
        >
          <span className="size-2.5 shrink-0 rounded-sm" style={{ background: g.color }} />
          <span className="text-left text-foreground">{g.label}</span>
          <span className="text-muted-foreground tabular-nums">{(n[g.key] ?? 0).toLocaleString()}</span>
        </button>
      ))}
    </div>
  );
}

export function TooltipBox({
  title,
  rows,
  hint,
}: {
  title: string;
  rows: { label: string; value: string; color?: string; strong?: boolean }[];
  hint?: string;
}) {
  return (
    <div className="min-w-40 rounded-md border bg-background px-2.5 py-1.5 text-xs shadow-md">
      <div className="mb-1 font-medium">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className={cn("flex items-center gap-2", r.strong && "font-medium")}>
          {r.color && <span className="size-2 rounded-sm" style={{ background: r.color }} />}
          <span className={r.strong ? undefined : "text-muted-foreground"}>{r.label}</span>
          <span className="ml-auto pl-3 font-mono tabular-nums">{r.value}</span>
        </div>
      ))}
      {hint && <div className="mt-1 text-muted-foreground">{hint}</div>}
    </div>
  );
}

/** A count that lists its records when clicked: the keyboard's way to the same lists as the bars. */
export function PickButton({
  bar,
  group,
  className,
  children,
}: {
  bar: string;
  group?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const params = useExploreParams();
  const picked = params.bar === bar && params.group === (group ?? null);
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={() => params.pick(bar, group)}
      className={cn("cursor-pointer rounded-sm underline-offset-2 hover:underline", picked && "font-semibold underline", className)}
    >
      {children}
    </button>
  );
}

/** Counts of every bar and group, closed by default. */
export function CountTable({
  heading,
  bars,
  groups,
}: {
  heading: string;
  bars: { key: string; label: string; counts: Counts }[];
  groups: Group[];
}) {
  return (
    <details className="text-sm">
      <summary className="w-fit cursor-pointer text-xs text-muted-foreground">Table view</summary>
      <div className="mt-2 max-h-96 overflow-auto rounded-lg border">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-muted text-muted-foreground">
            <tr>
              <th className="px-2 py-1.5 text-left font-medium">{heading}</th>
              {groups.map((g) => (
                <th key={g.key} className="px-2 py-1.5 text-right font-medium">
                  {groups.length > 1 ? g.label : "Records"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {bars.map((b) => (
              <tr key={b.key}>
                <td className="px-2 py-1 whitespace-nowrap">{b.label}</td>
                {groups.map((g) => (
                  <td key={g.key} className="px-2 py-1 text-right font-mono tabular-nums">
                    {b.counts[g.key] ? (
                      <PickButton bar={b.key} group={groups.length > 1 ? g.key : undefined}>
                        {b.counts[g.key].toLocaleString()}
                      </PickButton>
                    ) : (
                      <span className="text-muted-foreground">0</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function StatsTable({
  heading = "Group",
  groups,
  stats,
  excluded,
}: {
  heading?: string;
  groups: Group[];
  stats: Record<string, Summary | null>;
  excluded?: Counts;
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
  const anyExcluded = excluded && Object.keys(excluded).length > 0;
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-xs">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="px-2 py-1.5 text-left font-medium">{heading}</th>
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
            <tr key={g.key}>
              <td className="px-2 py-1">{g.label}</td>
              {cols.map(([k]) => (
                <td key={k} className="px-2 py-1 text-right font-mono tabular-nums">
                  {fmtStat(stats[g.key]?.[k])}
                </td>
              ))}
              {anyExcluded && (
                <td className="px-2 py-1 text-right font-mono tabular-nums">{excluded[g.key] ?? 0}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
