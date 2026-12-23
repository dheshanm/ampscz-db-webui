"use client";

import { type KeyboardEvent, useRef, useState } from "react";
import { useExploreParams } from "@/components/explore/use-explore-params";
import type { DateBin } from "@/lib/date-bins";
import { type Counts, total } from "@/lib/explore-analysis";
import type { Group } from "@/lib/explore-groups";
import { cn } from "@/lib/utils";

const MOVES: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** Groups × periods, shaded by count: for more groups than colors can tell apart. One tab stop; arrow keys move. */
export function CountGrid({ groups, bins }: { groups: Group[]; bins: (DateBin & { counts: Counts })[] }) {
  const { bar, group, pick } = useExploreParams();
  const table = useRef<HTMLTableElement>(null);
  const [active, setActive] = useState<[number, number]>([0, 0]);
  const [hover, setHover] = useState<[number, number] | null>(null);

  const max = bins.reduce((m, b) => Math.max(m, ...groups.map((g) => b.counts[g.key] ?? 0)), 1);
  // Square root: one large site would otherwise leave all others equally pale.
  const shade = (n: number) => {
    if (!n) return undefined;
    const pale = "color-mix(in oklab, var(--viz-seq-low) 45%, var(--background))";
    return `color-mix(in oklab, var(--viz-seq-high) ${Math.round(100 * Math.sqrt(n / max))}%, ${pale})`;
  };
  const steps = [...new Set([1, ...[0.25, 0.5, 0.75, 1].map((f) => Math.max(1, Math.round(max * f * f)))])];
  const count = (r: number, c: number) => bins[c]?.counts[groups[r]?.key] ?? 0;
  const labelEvery = Math.max(1, Math.ceil(bins.length / 10));
  const row = Math.min(active[0], groups.length - 1);
  const col = Math.min(active[1], bins.length - 1);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (count(row, col)) pick(bins[col].key, groups[row].key);
      return;
    }
    const move = MOVES[e.key];
    if (!move) return;
    e.preventDefault();
    const r = Math.max(0, Math.min(groups.length - 1, row + move[0]));
    const c = Math.max(0, Math.min(bins.length - 1, col + move[1]));
    setActive([r, c]);
    table.current?.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`)?.focus();
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 text-xs text-muted-foreground">
        <span aria-live="polite">
          {hover && groups[hover[0]] && bins[hover[1]] ? (
            <>
              <span className="font-medium text-foreground">{groups[hover[0]].label}</span> · {bins[hover[1]].label}:{" "}
              <span className="font-mono text-foreground">{count(...hover).toLocaleString()}</span> records
            </>
          ) : (
            "Point at a cell for its count, click it for its records."
          )}
        </span>
        <span className="flex items-center gap-2 tabular-nums">
          {steps.map((n) => (
            <span key={n} className="flex items-center gap-1">
              <span className="size-2.5 rounded-[2px]" style={{ background: shade(n) }} />
              {n.toLocaleString()}
            </span>
          ))}
          records
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border p-2">
        <table ref={table} role="grid" className="w-full border-separate border-spacing-px text-xs" onKeyDown={onKeyDown}>
          <thead>
            <tr className="text-muted-foreground">
              <th className="sticky left-0 w-px bg-background" />
              {bins.map((b, c) => (
                <th key={b.key} className="relative h-5 min-w-3 p-0 text-left font-normal">
                  <span className="sr-only">{b.label}</span>
                  {c % labelEvery === 0 && c + labelEvery / 2 < bins.length && (
                    <span aria-hidden className="absolute top-0 left-0 whitespace-nowrap">
                      {b.tick}
                    </span>
                  )}
                </th>
              ))}
              <th className="w-px pl-2 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody onMouseLeave={() => setHover(null)}>
            {groups.map((g, r) => (
              <tr key={g.key}>
                <th scope="row" className="sticky left-0 bg-background pr-2 text-left font-normal whitespace-nowrap">
                  {g.label}
                </th>
                {bins.map((b, c) => {
                  const n = count(r, c);
                  const picked = bar === b.key && (group === g.key || !group);
                  return (
                    <td
                      key={b.key}
                      data-cell={`${r}-${c}`}
                      tabIndex={r === row && c === col ? 0 : -1}
                      aria-label={`${g.label}, ${b.label}: ${n} records`}
                      aria-selected={picked}
                      onMouseEnter={() => setHover([r, c])}
                      onFocus={() => {
                        setActive([r, c]);
                        setHover([r, c]);
                      }}
                      onClick={() => n && pick(b.key, g.key)}
                      className={cn(
                        "h-5 rounded-[2px] p-0 outline-offset-0 outline-foreground hover:outline-1 focus-visible:outline-2",
                        n ? "cursor-pointer" : "bg-muted/40",
                        picked && n > 0 && "outline-2",
                      )}
                      style={{ background: shade(n) }}
                    />
                  );
                })}
                <td className="pl-2 text-right font-mono text-muted-foreground tabular-nums">
                  {total(Object.fromEntries(bins.map((b) => [b.key, b.counts[g.key] ?? 0]))).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
