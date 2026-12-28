"use client";

import { ArrowDown, ArrowUp, Check, ChevronRight } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";
import { ClassSwatch } from "@/components/class-swatch";
import { Citation, SourceName } from "@/components/equivalents/citation";
import { STATUS_META, StatusBadge } from "@/components/equivalents/status";
import { SubjectCount } from "@/components/equivalents/subject-count";
import { SearchBox } from "@/components/search-box";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { otherSources, publishesValue } from "@/lib/equivalents-sources";
import { formatStatuses, parseStatuses, STATUS_ORDER } from "@/lib/equivalents-status";
import { splitDrugName, type Usage } from "@/lib/equivalents-usage";
import {
  type EquivalenceEntry,
  EQUIVALENCE_TABLES,
  type EquivalenceTable,
  factorPerMg,
  getSource,
  NEEDS_REVIEW,
  tableDisplay,
  type Verification,
} from "@/lib/medication-equivalents";
import { cn, HIT_AREA } from "@/lib/utils";
import { useArrival } from "./linked-row";
import { LINKED_ROW, ROW_SCROLL_MARGIN, rowId } from "./row-id";
import { useTableParams } from "./use-table-params";

/** Up to `digits` significant digits, without trailing zeros. */
const fmt = (v: number, digits = 6) => Number(v.toPrecision(digits)).toLocaleString("en-US", { maximumFractionDigits: 6 });
const NONE: Usage = { subjects: 0, entries: 0 };

interface Row {
  id: string;
  entry: EquivalenceEntry;
  name: string;
  brands: string;
  usage: Usage;
}

/* --------------------------------------------------------------------- sorting */

const SORTS = ["drug", "subjects", "entries", "status"] as const;
type SortKey = (typeof SORTS)[number];
interface Sort {
  key: SortKey;
  desc: boolean;
}

const COMPARE: Record<SortKey, (a: Row, b: Row) => number> = {
  drug: (a, b) => a.name.localeCompare(b.name),
  subjects: (a, b) => a.usage.subjects - b.usage.subjects,
  entries: (a, b) => a.usage.entries - b.usage.entries,
  status: (a, b) => STATUS_ORDER.indexOf(a.entry.status) - STATUS_ORDER.indexOf(b.entry.status),
};

/** Most-taken drugs first: that is where a wrong value matters. */
const DEFAULT_SORT = "-subjects";

function parseSort(raw: string | null): Sort {
  const key = SORTS.find((s) => s === raw?.replace(/^-/, ""));
  return key ? { key, desc: raw!.startsWith("-") } : { key: "subjects", desc: true };
}

/* ----------------------------------------------------------------------- table */

/** Whether any drug of the table has values from other sources to compare with. */
const isCompared = (t: EquivalenceTable) => t.entries.some((e) => e.alternatives?.length);

/** `usage`: by key of the entry. `linked`: key of the drug that the URL points to. */
export function ValuesTable({ tableId, usage, linked }: { tableId: string; usage: Record<string, Usage>; linked?: string }) {
  const table = EQUIVALENCE_TABLES.find((t) => t.id === tableId)!;
  const { reference, usedBy } = tableDisplay(table);
  const compared = isCompared(table);
  const { sp, set } = useTableParams();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  useArrival(tableId, linked, (id) => {
    setOpen((prev) => new Set(prev).add(id));
    return true;
  });

  const statuses = parseStatuses(sp.get("status"));
  const takenOnly = sp.get("taken") === "1";
  const q = (sp.get("q") ?? "").trim().toLowerCase();
  const sort = parseSort(sp.get("sort"));

  const all = table.entries.map((entry): Row => {
    const id = String(entry.key);
    return { id, entry, ...splitDrugName(entry.drug), usage: usage[id] ?? NONE };
  });
  const rows = all
    .filter(
      (r) =>
        statuses.includes(r.entry.status) &&
        (!takenOnly || r.usage.subjects > 0) &&
        (!q || r.entry.drug.toLowerCase().includes(q) || r.id === q),
    )
    .sort((a, b) => COMPARE[sort.key](a, b) * (sort.desc ? -1 : 1) || a.name.localeCompare(b.name));

  const allOpen = rows.length > 0 && rows.every((r) => open.has(r.id));
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const sortBy = (key: SortKey) => {
    // Counts start with the most, text and status with the first.
    const desc = sort.key === key ? !sort.desc : key === "subjects" || key === "entries";
    const value = (desc ? "-" : "") + key;
    set({ sort: value === DEFAULT_SORT ? null : value });
  };
  // Only the statuses this table has: the others have no box to tick.
  const present = STATUS_ORDER.filter((s) => table.entries.some((e) => e.status === s));
  const noneTicked = !present.some((s) => statuses.includes(s));
  const filtered = !present.every((s) => statuses.includes(s)) || takenOnly || q !== "";
  const viewAll = <TextButton onClick={() => set({ status: null, taken: null, q: null })}>View all</TextButton>;

  return (
    <section aria-label="Values" className="space-y-2">
      <div className="sticky top-21 z-10 -mx-1 flex flex-wrap items-center gap-2 bg-background px-1 py-2 xl:h-12 xl:flex-nowrap">
        <SearchBox
          label="Search drugs"
          // Tables keyed by name have no brands.
          placeholder={table.keyedBy === "med_id" ? "Drug or brand…" : "Drug…"}
          value={sp.get("q") ?? ""}
          onChange={(v) => set({ q: v || null })}
        />
        <ToggleGroup
          type="multiple"
          size="sm"
          variant="outline"
          spacing={0}
          value={statuses}
          onValueChange={(v) => set({ status: formatStatuses(v) })}
          aria-label="Statuses shown"
        >
          {present.map((s) => {
            const n = table.entries.filter((e) => e.status === s).length;
            return (
              <ToggleGroupItem
                key={s}
                value={s}
                title={STATUS_META[s].blurb}
                // No fill: all are ticked by default, and the ticks say it.
                className="data-[state=on]:bg-transparent data-[state=on]:hover:bg-muted dark:data-[state=on]:bg-transparent dark:data-[state=on]:hover:bg-muted"
              >
                {/* Always there, so a click moves nothing. Ticked means shown. */}
                <span
                  className="flex size-3.5 items-center justify-center rounded-[4px] border border-muted-foreground/80 text-transparent group-data-[state=on]/toggle:border-foreground/70 group-data-[state=on]/toggle:bg-foreground/70 group-data-[state=on]/toggle:text-background"
                  aria-hidden
                >
                  <Check className="size-2.5" strokeWidth={3.5} />
                </span>
                {STATUS_META[s].label} <span className="font-normal tabular-nums">{n}</span>
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
        <Button
          variant="outline"
          size="sm"
          title="Tick every status except Verified"
          onClick={() => set({ status: formatStatuses(NEEDS_REVIEW) })}
        >
          Needs a decision
        </Button>
        <label className="flex cursor-pointer items-center gap-2 text-[0.8rem] whitespace-nowrap">
          <Switch size="sm" checked={takenOnly} onCheckedChange={(on) => set({ taken: on ? "1" : null })} />
          Taken in the cohort
        </label>
      </div>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span aria-live="polite" className="tabular-nums">
          {rows.length === all.length ? `${all.length} values` : `${rows.length} of ${all.length} values`}
        </span>
        {/* From nothing ticked, one more click shows a single status. */}
        {filtered ? viewAll : <TextButton onClick={() => set({ status: formatStatuses([]) })}>Untick all</TextButton>}
        {rows.length > 0 && (
          <TextButton onClick={() => setOpen(allOpen ? new Set() : new Set(rows.map((r) => r.id)))}>
            {allOpen ? "Collapse all" : "Expand all"}
          </TextButton>
        )}
      </div>

      {/* From xl on the table fits: without a scroll container of its own, its header can stick to the page. */}
      <div className="overflow-x-auto rounded-lg border xl:overflow-visible">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground [&_th]:bg-muted [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium [&_th]:whitespace-nowrap xl:[&_th]:sticky xl:[&_th]:top-33 xl:[&_th]:z-10 xl:[&_th:first-child]:rounded-tl-lg xl:[&_th:last-child]:rounded-tr-lg">
            <tr>
              <SortHeader label="Drug" sortKey="drug" sort={sort} onSort={sortBy} />
              <SortHeader
                label="Subjects"
                sortKey="subjects"
                sort={sort}
                onSort={sortBy}
                right
                title="Subjects with an entry of this drug"
              />
              <SortHeader
                label="Entries"
                sortKey="entries"
                sort={sort}
                onSort={sortBy}
                right
                title="Entries on the medication forms. A change of dose is a new entry, so this is not the number of courses."
              />
              <th className="text-right" title={table.valueMeaning}>
                {usedBy ? "Value used" : "Value"}
              </th>
              <th className="text-right" title={`mg of ${reference} that 1 mg of the drug counts as`}>
                1 mg equals
              </th>
              <SortHeader label="Status" sortKey="status" sort={sort} onSort={sortBy} />
              <th>Source</th>
              {compared && (
                <th title="Published values on the same scale, and how many times the value in the table they are">
                  Other sources
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <DrugRows
                key={r.id}
                row={r}
                table={table}
                linked={r.id === linked}
                open={open.has(r.id)}
                onToggle={() => toggle(r.id)}
              />
            ))}
            {rows.length === 0 && (
              <tr className="border-t">
                <td colSpan={compared ? 8 : 7} className="px-3 py-6 text-center text-muted-foreground">
                  {noneTicked ? "No status is ticked." : "No value matches these filters."} {viewAll}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DrugRows({
  row,
  table,
  linked,
  open,
  onToggle,
}: {
  row: Row;
  table: EquivalenceTable;
  linked: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { entry, usage } = row;
  const compared = isCompared(table);
  const { reference } = tableDisplay(table);
  const detailId = `detail-${table.id}-${row.id}`;
  const perMg = fmt(factorPerMg(table, entry.value), 3);
  return (
    <Fragment>
      <tr
        id={rowId(row.id)}
        className={cn(
          "cursor-pointer border-t hover:bg-muted/40",
          ROW_SCROLL_MARGIN,
          open && "bg-muted/40",
          linked && LINKED_ROW,
        )}
        onClick={onToggle}
      >
        <td className="px-3 py-1.5">
          {/* The row takes the click as well; this is what the keyboard and screen readers use. */}
          <button
            type="button"
            aria-expanded={open}
            aria-controls={open ? detailId : undefined}
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
            className="flex items-baseline gap-1.5 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ChevronRight
              aria-hidden
              className={cn("size-3.5 shrink-0 self-center text-muted-foreground transition-transform", open && "rotate-90")}
            />
            {/* On every row, as on the timeline. */}
            <ClassSwatch medClass={table.medClass} className="mr-0.5 self-center" />
            <span>
              <span className="font-medium">{row.name}</span>
              {row.brands && <span className="ml-1.5 text-xs text-muted-foreground">{row.brands}</span>}
            </span>
          </button>
        </td>
        <td className="px-3 py-1.5 text-right font-mono tabular-nums">
          <SubjectCount id={row.id} name={row.name} n={usage.subjects} />
        </td>
        <Count n={usage.entries} />
        <td className="px-3 py-1.5 text-right font-mono tabular-nums">{fmt(entry.value)}</td>
        <td
          className="px-3 py-1.5 text-right font-mono whitespace-nowrap text-muted-foreground tabular-nums"
          title={`${perMg} mg ${reference}`}
        >
          {perMg} mg
        </td>
        <td className="px-3 py-1.5">
          <StatusBadge status={entry.status} />
        </td>
        <td className="px-3 py-1.5 text-xs whitespace-nowrap text-muted-foreground">
          <SourceName id={entry.source} />
        </td>
        {compared && (
          <td className="px-3 py-1.5 text-xs whitespace-nowrap">
            <OtherSources entry={entry} />
          </td>
        )}
      </tr>
      {open && (
        <tr id={detailId} className="bg-muted/40">
          <td colSpan={compared ? 8 : 7} className="px-3 pt-1 pb-4 pl-8">
            <Details entry={entry} table={table} />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

/** Zero is recessive: a value nobody uses matters less. */
function Count({ n }: { n: number }) {
  return (
    <td className={cn("px-3 py-1.5 text-right font-mono tabular-nums", n === 0 && "text-muted-foreground/60")}>
      {n.toLocaleString("en-US")}
    </td>
  );
}

const times = (ratio: number) => `${fmt(ratio, 2)}×`;

/** The span of the published values, and how far from the one in the table they are. */
function OtherSources({ entry }: { entry: EquivalenceEntry }) {
  const values = otherSources(entry).map((a) => a.value);
  if (values.length === 0) return <span className="text-muted-foreground/60">—</span>;
  const [min, max] = [Math.min(...values), Math.max(...values)];
  if (min === max && min === entry.value) return <span className="text-muted-foreground">same</span>;
  const [low, high] = [times(min / entry.value), times(max / entry.value)];
  return (
    <>
      <span className="font-mono tabular-nums">{min === max ? fmt(min) : `${fmt(min)}–${fmt(max)}`}</span>{" "}
      <span className="text-muted-foreground">({low === high ? low : `${low.slice(0, -1)}–${high}`})</span>
    </>
  );
}

function Details({ entry, table }: { entry: EquivalenceEntry; table: EquivalenceTable }) {
  const others = otherSources(entry);
  return (
    <div className="grid max-w-5xl gap-x-8 gap-y-3 text-xs lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="space-y-3">
        {entry.note && <p className="text-sm leading-relaxed">{entry.note}</p>}
        <Citation id={entry.source} />
        <Checked entry={entry} />
        <p className="text-muted-foreground">
          {table.keyedBy === "med_id" ? "med_id" : "Looked up as"} <code className="text-foreground">{entry.key}</code>
        </p>
      </div>
      {/* With nothing to compare, it would only repeat the row above. */}
      {others.length > 0 && (
        <table className="h-fit w-full">
          <thead className="text-left text-muted-foreground [&_th]:pb-1 [&_th]:font-medium">
            <tr>
              <th>Source</th>
              <th className="text-right">Value</th>
              <th className="pl-4 text-right">1 mg equals</th>
              <th className="pl-4 text-right" title="The value divided by the one in use">
                Ratio
              </th>
            </tr>
          </thead>
          <tbody className="[&_td]:border-t [&_td]:py-1">
            <SourceRow table={table} value={entry.value} inUse={entry.value} className="font-medium">
              <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                {publishesValue(entry) ? (
                  <SourceName id={entry.source} />
                ) : (
                  <span
                    title={`The table cites ${getSource(entry.source)?.short ?? entry.source}, which does not give this value`}
                  >
                    No matching source
                  </span>
                )}
                {/* The border, because the fill is too close to the open row in the light theme. */}
                <Badge variant="secondary" className="border-border">
                  In use
                </Badge>
              </span>
            </SourceRow>
            {others.map((a) => (
              <SourceRow key={a.source} table={table} value={a.value} inUse={entry.value}>
                <SourceName id={a.source} />
                <CheckMark verified={a.verified} />
              </SourceRow>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/**
 * That a comparison value was read against its own source, and where.
 *
 * A tick rather than a line: the comparison table has four columns already, and what a reviewer
 * needs at a glance is only whether anyone checked. The locus is in the tooltip. An alternative
 * without evidence shows nothing, so the gap reads as a gap.
 */
function CheckMark({ verified }: { verified?: Verification }) {
  if (!verified) return null;
  const where = `Checked against ${getSource(verified.source)?.short ?? verified.source}, ${verified.locus} — ${verified.date}${verified.printed ? `. Printed there as ${verified.printed}` : ""}`;
  return (
    <span title={where} className="ml-1 inline-flex align-middle text-muted-foreground">
      <Check aria-hidden className="size-3" />
      <span className="sr-only">{where}</span>
    </span>
  );
}

/**
 * Which printed table this value was read against, and when.
 *
 * The page's weak point was that "Verified" rested on nobody's signature. Naming the page a
 * reviewer can open turns the claim into something they can refute in a minute.
 */
function Checked({ entry }: { entry: EquivalenceEntry }) {
  const v = entry.verified;
  if (!v) return null;
  return (
    <p className="flex items-baseline gap-1.5 text-muted-foreground">
      <Check aria-hidden className="size-3 shrink-0 self-center" />
      <span>
        Checked against <SourceName id={v.source} />, {v.locus} — {v.date}
        {v.printed && (
          <>
            . Printed there as <span className="text-foreground">{v.printed}</span>
          </>
        )}
      </span>
    </p>
  );
}

/** A value of one source, and how many times the value in use it is. `children`: name of the source. */
function SourceRow({
  table,
  value,
  inUse,
  className,
  children,
}: {
  table: EquivalenceTable;
  value: number;
  inUse: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <tr className={className}>
      <td>{children}</td>
      <td className="pl-4 text-right font-mono tabular-nums">{fmt(value)}</td>
      <td className="pl-4 text-right font-mono whitespace-nowrap tabular-nums" title={`mg ${tableDisplay(table).reference}`}>
        {fmt(factorPerMg(table, value), 3)} mg
      </td>
      <td className="pl-4 text-right font-mono tabular-nums">{times(value / inUse)}</td>
    </tr>
  );
}

/* -------------------------------------------------------------------- controls */

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  right,
  title,
}: {
  label: string;
  sortKey: SortKey;
  sort: Sort;
  onSort: (key: SortKey) => void;
  right?: boolean;
  title?: string;
}) {
  const active = sort.key === sortKey;
  const Arrow = sort.desc ? ArrowDown : ArrowUp;
  return (
    <th aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined} className={cn(right && "text-right")}>
      <button
        type="button"
        title={title}
        onClick={() => onSort(sortKey)}
        className={cn(
          HIT_AREA,
          "relative inline-flex items-center gap-1 rounded-sm font-medium outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
          active && "text-foreground",
        )}
      >
        {/* On the free side of a right-aligned label, which stays above its numbers. */}
        {right && active && <Arrow aria-hidden className="size-3" />}
        {label}
        {!right && active && <Arrow aria-hidden className="size-3" />}
      </button>
    </th>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("relative underline underline-offset-2 hover:text-foreground", HIT_AREA)}
    >
      {children}
    </button>
  );
}
