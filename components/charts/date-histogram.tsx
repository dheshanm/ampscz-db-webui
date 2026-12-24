"use client";

import { Bar, BarChart, CartesianGrid, ReferenceArea, XAxis, YAxis } from "recharts";
import { useExploreParams } from "@/components/explore/use-explore-params";
import { FilterSelect } from "@/components/subject/subject-filters";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { UNIT_LABELS, unitsFor } from "@/lib/date-bins";
import { type Distribution, MISSING, NO_CONSENT, total, UNREADABLE } from "@/lib/explore-analysis";
import { CountGrid } from "./count-grid";
import { CLICKABLE_CHART, CountTable, Empty, Legend, PickButton, StatsTable, TooltipBox } from "./chart-parts";

type DateDistribution = Extract<Distribution, { kind: "date" }>;
type Bin = DateDistribution["bins"][number];

/** When the dates of a variable fall: on the calendar, or in days since consent. */
export function DateHistogram({ d }: { d: DateDistribution }) {
  const { sp, pending, update } = useExploreParams();
  const requested = sp.get("unit") ?? "";
  const grid = d.groups.length > 1 && (d.tooMany || sp.get("view") === "grid");
  const widened = requested && requested !== d.unit && (unitsFor(d.axis) as readonly string[]).includes(requested);

  return (
    <div className="space-y-3" data-pending={pending || undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label="Time axis"
          value={d.axis}
          onValueChange={(v) => v && update({ axis: v === "day" ? "day" : null, unit: null })}
        >
          <ToggleGroupItem value="calendar">Calendar</ToggleGroupItem>
          <ToggleGroupItem value="day">Study day</ToggleGroupItem>
        </ToggleGroup>
        <FilterSelect
          placeholder={`Automatic (${UNIT_LABELS[d.unit].toLowerCase()})`}
          value={requested}
          options={unitsFor(d.axis).map((u) => ({
            value: u,
            label: d.axis === "day" ? UNIT_LABELS[u] : `By ${UNIT_LABELS[u].toLowerCase()}`,
          }))}
          onChange={(v) => update({ unit: v })}
          className="w-44"
        />
        {d.groups.length > 1 && !d.tooMany && (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="View"
            value={grid ? "grid" : "bars"}
            onValueChange={(v) => v && update({ view: v === "grid" ? "grid" : null })}
          >
            <ToggleGroupItem value="bars">Stacked bars</ToggleGroupItem>
            <ToggleGroupItem value="grid">Grid</ToggleGroupItem>
          </ToggleGroup>
        )}
        <span className="text-xs text-muted-foreground">
          {d.shown.toLocaleString()} records
          {d.range && `, ${d.range[0]} to ${d.range[1]}`}
        </span>
      </div>

      {widened && (
        <p className="text-xs text-muted-foreground">
          {UNIT_LABELS[requested as keyof typeof UNIT_LABELS]} bars would be too many for this range, so these are{" "}
          {UNIT_LABELS[d.unit].toLowerCase()} bars.
        </p>
      )}
      {d.shown === 0 ? (
        <Empty>No dates to show with these filters.</Empty>
      ) : grid ? (
        <>
          {d.tooMany && (
            <p className="text-xs text-muted-foreground">
              {d.groups.length} groups are too many to tell apart by color, so each has its own row.
            </p>
          )}
          <CountGrid groups={d.groups} bins={d.bins} />
        </>
      ) : (
        <>
          <Legend groups={d.groups} n={shownPerGroup(d)} />
          <Bars d={d} />
          <CountTable heading={d.axis === "day" ? "Study day" : "Period"} bars={d.bins} groups={d.groups} />
        </>
      )}
      {d.axis === "day" && d.shown > 0 && (
        <p className="text-xs text-muted-foreground">Study day 1 is the day of consent, as in the Medications tab.</p>
      )}
      <NotShown d={d} />
      {d.stats && d.shown > 0 && <StatsTable heading="Study days" groups={d.groups} stats={d.stats} />}
    </div>
  );
}

function shownPerGroup(d: DateDistribution) {
  return Object.fromEntries(d.groups.map((g) => [g.key, d.bins.reduce((sum, b) => sum + (b.counts[g.key] ?? 0), 0)]));
}

function Bars({ d }: { d: DateDistribution }) {
  const { bar, focus, pick } = useExploreParams();
  const focused = d.groups.find((g) => g.key === focus);
  // The group in focus moves to the baseline, where its heights can be compared.
  const stack = focused ? [focused, ...d.groups.filter((g) => g !== focused)] : d.groups;
  const single = d.groups.length === 1;
  const ticks = new Map(d.bins.map((b) => [b.key, b.tick]));

  return (
    <ChartContainer config={{}} className={CLICKABLE_CHART} style={{ height: 320 }}>
      <BarChart
        // Recharts keeps the stacking order of the first render, so a new order needs a new chart.
        key={focused?.key ?? "all"}
        data={d.bins}
        margin={{ left: 0, right: 8, top: 4, bottom: 0 }}
        barCategoryGap={d.bins.length > 100 ? 0 : 1}
        className="cursor-pointer"
        // Beside or above the bars: the whole period.
        onClick={({ activeLabel }) => {
          const b = d.bins.find((x) => x.key === String(activeLabel));
          if (b && total(b.counts)) pick(b.key);
        }}
      >
        <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
        {bar && ticks.has(bar) && <ReferenceArea x1={bar} x2={bar} fill="var(--viz-context)" fillOpacity={0.5} />}
        <XAxis
          dataKey="key"
          tickFormatter={(k: string) => ticks.get(k) ?? k}
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 11 }}
          interval="preserveStart"
          minTickGap={24}
        />
        <YAxis tickLine={false} axisLine={false} width={44} tick={{ fontSize: 11 }} allowDecimals={false} />
        <ChartTooltip
          cursor={{ fill: "var(--muted)", opacity: 0.5 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const b = payload[0].payload as Bin;
            return (
              <TooltipBox
                title={b.label}
                rows={[
                  ...(single
                    ? []
                    : d.groups
                        .filter((g) => b.counts[g.key])
                        .map((g) => ({
                          label: g.label,
                          value: b.counts[g.key].toLocaleString(),
                          color: g.color,
                          strong: g === focused,
                        }))),
                  { label: single ? "Records" : "Total", value: total(b.counts).toLocaleString() },
                ]}
                hint="Click for the records"
              />
            );
          }}
        />
        {stack.map((g) => (
          <Bar
            key={g.key}
            stackId="all"
            // A function: as a string, keys with dots would be read as paths.
            dataKey={(b: Bin) => b.counts[g.key] ?? 0}
            name={g.label}
            fill={g.color}
            fillOpacity={focused && g !== focused ? 0.2 : 1}
            stroke="var(--background)"
            strokeWidth={single || d.bins.length > 100 ? 0 : 1}
            isAnimationActive={false}
            onClick={(entry, _, e) => {
              e.stopPropagation();
              pick((entry.payload as Bin).key, single ? undefined : g.key);
            }}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}

/** Records with a value that the chart can't place. Each count lists its records. */
function NotShown({ d }: { d: DateDistribution }) {
  const missing = total(d.missing);
  if (missing + d.noConsent + d.unreadable === 0) return null;
  const codes = Object.entries(d.missing)
    .sort((a, b) => b[1] - a[1])
    .map(([code, n]) => `${code}: ${n.toLocaleString()}`)
    .join(", ");
  return (
    <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
      Not in the chart:
      {missing > 0 && (
        <span>
          <PickButton bar={MISSING}>{missing.toLocaleString()} missing-data codes</PickButton> ({codes})
        </span>
      )}
      {d.noConsent > 0 && <PickButton bar={NO_CONSENT}>{d.noConsent.toLocaleString()} without a consent date</PickButton>}
      {d.unreadable > 0 && <PickButton bar={UNREADABLE}>{d.unreadable.toLocaleString()} not a valid date</PickButton>}
    </p>
  );
}
