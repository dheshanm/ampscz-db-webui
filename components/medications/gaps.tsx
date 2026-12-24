import { BadgeCheck } from "lucide-react";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { affectsDoseMeasures, type FieldState, fieldStates, type Gap, GAPS, rowGaps, type TimelineRow } from "@/lib/medications";
import { cn } from "@/lib/utils";

/** Warning text in a tooltip, which is dark in light mode and light in dark mode. */
export const TOOLTIP_WARN = "font-medium text-amber-300 dark:text-amber-700";

/** Special code (111 / 777 / 888): medication unknown or not coded. */
export const isUnknownMed = (r: TimelineRow) => r.family.key === "unknown";

export const hatch = (color: string) =>
  `repeating-linear-gradient(135deg, ${color} 0 3px, color-mix(in srgb, ${color} 25%, transparent) 3px 6px)`;

/** Outline of a bar: darker than its fill in the light theme, where amber and pink hardly show on white. */
const edge = (color: string) => `color-mix(in srgb, ${color}, black var(--viz-edge))`;

/** Bar fills: the more of the fill is gone, the less is known about the amount taken. */
export const FILLS = {
  solid: (color: string): CSSProperties => ({ background: color, border: `1px solid ${edge(color)}` }),
  /** Compliance or (intermittent use) frequency missing. */
  pale: (color: string): CSSProperties => ({
    background: `color-mix(in srgb, ${color} 25%, transparent)`,
    border: `1.5px solid ${edge(color)}`,
  }),
  /** Dose missing. */
  hollow: (color: string): CSSProperties => ({ border: `1.5px solid ${edge(color)}` }),
  hatched: (color: string): CSSProperties => ({ background: hatch(color) }),
};
export type Fill = keyof typeof FILLS;

/** Unknown medications stay hatched: their gaps show in the columns only. */
export function barFill(r: TimelineRow): Fill {
  if (isUnknownMed(r)) return "hatched";
  const f = fieldStates(r.med);
  return f.dose === "missing" ? "hollow" : f.compliance === "missing" || f.frequency === "missing" ? "pale" : "solid";
}

/** `strong`: the gap makes a derived dose measure NA. */
export function MissingChip({ label, strong }: { label: string; strong: boolean }) {
  return (
    <span
      title={`${label} missing${strong ? ": makes dose measures NA" : ""}`}
      className={cn(
        "inline-flex h-4 min-w-5 items-center justify-center rounded border px-1 text-[11px] leading-none font-semibold",
        strong
          ? "border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-300"
          : "border-muted-foreground/40 text-muted-foreground",
      )}
    >
      <span aria-hidden>?</span>
      <span className="sr-only">{label} missing</span>
    </span>
  );
}

export function NotAsked({ label }: { label: string }) {
  return (
    <span className="text-muted-foreground/80" title={`${label} is not asked for intermittent use`}>
      n/a
    </span>
  );
}

/** One field of an entry: its value, a "?" when it is missing, or "n/a" when it was never asked. */
export function FieldCell({ label, value, state, strong }: { label: string; value: string; state: FieldState; strong: boolean }) {
  if (state === "known") return <span className="whitespace-nowrap tabular-nums">{value}</span>;
  return state === "missing" ? <MissingChip label={label} strong={strong} /> : <NotAsked label={label} />;
}

/** `strong`: at least one of the entries makes a dose measure NA because of it. */
export function countGaps(rows: TimelineRow[]): Record<Gap, { n: number; strong: boolean }> {
  const out = Object.fromEntries(GAPS.map((g) => [g, { n: 0, strong: false }])) as Record<Gap, { n: number; strong: boolean }>;
  for (const r of rows) {
    for (const g of rowGaps(r)) {
      out[g].n++;
      // Without med_use, the dose counts as a daily dose: that can't make the measures NA.
      out[g].strong ||= g !== "use" && affectsDoseMeasures(r.med);
    }
  }
  return out;
}

/**
 * Number of entries per gap. Selecting one dims every entry without it.
 * `toCheck`: entries with an unknown medication or contradictory dates. They can
 * have every field filled in, but must not get the green "all good" mark.
 */
export function GapSummary({
  counts,
  toCheck,
  selected,
  onSelect,
}: {
  counts: ReturnType<typeof countGaps>;
  toCheck: number;
  selected: Gap | null;
  onSelect: (gap: Gap | null) => void;
}) {
  const shown = GAPS.filter((g) => counts[g].n > 0);
  if (shown.length === 0) {
    return toCheck === 0 ? (
      <span
        className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 py-0.5 pr-2 pl-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300"
        title="Every entry has a dose, compliance (daily use) or frequency (intermittent use), dates and use"
      >
        <BadgeCheck className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
        No missing fields
      </span>
    ) : (
      <span className="text-xs text-muted-foreground" title="Unknown or not coded medication, or contradictory dates">
        No missing fields · {toCheck} {toCheck === 1 ? "entry" : "entries"} to check
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="Entries with missing information">
      <span className="text-muted-foreground">Missing:</span>
      {shown.map((g) => (
        <Button
          key={g}
          size="xs"
          variant={selected === g ? "default" : "outline"}
          aria-pressed={selected === g}
          title={`${selected === g ? "Show all entries" : `Highlight the entries with missing ${g}`}${counts[g].strong ? "\n● includes antipsychotics / benzodiazepines / antidepressants: makes dose measures NA" : ""}`}
          onClick={() => onSelect(selected === g ? null : g)}
        >
          {counts[g].strong && <span className="size-1.5 rounded-full bg-amber-500" aria-hidden />}
          {g} <span className="tabular-nums">{counts[g].n}</span>
        </Button>
      ))}
    </div>
  );
}
