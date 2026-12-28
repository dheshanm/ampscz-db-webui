"use client";

import { useTable } from "@tanstack/react-table";
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Columns3, Info } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import Link from "@/components/nav/app-link";
import { TooltipCard } from "@/components/tooltip-card";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import {
  MED_COLUMNS,
  type MedColumnKey,
  medTableColumns,
  medTableFeatures,
  OPTIONAL_COLUMNS,
  visibleColumns,
} from "@/lib/medication-table";
import {
  affectsDoseMeasures,
  type CleanDate,
  fieldStates,
  formatStudyDay,
  indicationText,
  isNoMeds,
  medStatus,
  noMedsPeriods,
  studyDay,
  type TimelineRow,
} from "@/lib/medications";
import { cn, HIT_AREA } from "@/lib/utils";
import { complianceText, dateText, details, DoseCell, EntryDetails, medUseLabel, rowName } from "./entry-details";
import { FieldCell, MissingChip } from "./gaps";
import { NoMedsDetails } from "./no-meds-row";
import { useColumnChoice } from "./use-column-choice";
import { useElementWidth } from "./use-track-width";

/* ------------------------------------------------------------------ cells */

/** What the cells of a row need besides the row. */
interface CellContext {
  /** All medications of the subject, shown in the table or not: a "no meds" answer can contradict them. */
  meds: TimelineRow[];
  consent: string | null;
  useLabels: Record<string, string>;
  hrefs: Record<string, string>;
}

/** Everything the timeline says about an entry, for what the columns of a table have no room for. */
function EntryInfo({ row: r, meds, consent, useLabels }: { row: TimelineRow } & CellContext) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Details of ${rowName(r)}`}
          className={cn(
            "relative block cursor-help rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
            HIT_AREA,
          )}
        >
          <Info className="size-3.5" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipCard className="max-w-sm">
        {isNoMeds(r) ? (
          <NoMedsDetails periods={noMedsPeriods([r])} meds={meds} consent={consent} />
        ) : (
          <>
            <div className="mb-1 text-sm font-medium">{rowName(r)}</div>
            <EntryDetails row={r} info={details(r, consent, useLabels)} warn="font-medium text-amber-700 dark:text-amber-400" />
          </>
        )}
      </TooltipCard>
    </Tooltip>
  );
}

function NameCell({ row: r, href }: { row: TimelineRow; href: string }) {
  return (
    <div className="flex max-w-52 items-center gap-1.5 @max-[45rem]:max-w-32 @min-[104rem]:max-w-76">
      <span
        className={cn("size-2 shrink-0 rounded-sm", isNoMeds(r) && "border border-foreground/60")}
        style={isNoMeds(r) ? undefined : { background: r.family.color }}
        title={isNoMeds(r) ? undefined : r.family.label}
      />
      <Link href={href} prefetch={false} className="min-w-0 truncate hover:underline" title={rowName(r)}>
        {rowName(r)}
      </Link>
      {/* Here and not in a column that can be hidden. */}
      {r.flags.length > 0 && (
        <span title={r.flags.join("; ")} className="shrink-0 text-amber-700 dark:text-amber-400">
          <AlertTriangle className="size-3.5" aria-hidden />
          <span className="sr-only">{r.flags.join("; ")}</span>
        </span>
      )}
    </div>
  );
}

/** Where cells wrap, a date would otherwise break at its hyphens. */
const NoWrap = ({ children }: { children: ReactNode }) => <span className="whitespace-nowrap">{children}</span>;

/** A date with its study day. Why a date is unknown is in the info card. */
function DateCell({ date: d, consent }: { date: CleanDate; consent: string | null }) {
  if (!d.date) return <span title={dateText(d, consent)}>unknown</span>;
  return (
    <>
      <NoWrap>{d.date}</NoWrap>
      {consent && (
        <>
          {" "}
          <NoWrap>({formatStudyDay(studyDay(d.date, consent))})</NoWrap>
        </>
      )}
    </>
  );
}

/** Without the status beside it, the end of an ongoing entry would read as the day it was stopped. */
function EndCell({ row: r, consent, statusShown }: { row: TimelineRow; consent: string | null; statusShown: boolean }) {
  if (statusShown || !r.ongoing || !r.end.date) return <DateCell date={r.end} consent={consent} />;
  const day = consent ? ` (${formatStudyDay(studyDay(r.end.date, consent))})` : "";
  return (
    <span title={`Ongoing as of ${r.end.date}${day}`}>
      <NoWrap>{r.end.date}</NoWrap> <span className="text-muted-foreground">ongoing</span>
    </span>
  );
}

function Cell({
  column,
  row: r,
  statusShown,
  consent,
  useLabels,
  hrefs,
}: { column: MedColumnKey; row: TimelineRow; statusShown: boolean } & CellContext): ReactNode {
  switch (column) {
    case "name":
      return <NameCell row={r} href={hrefs[r.key]} />;
    case "class":
      return (
        <span className="block max-w-40 truncate" title={r.med.medClass}>
          {r.med.medClass}
        </span>
      );
    case "indication": {
      if (isNoMeds(r)) return "—";
      const text = indicationText(r.med);
      if (!text) return <MissingChip label="Indication" strong={false} />;
      return (
        <span className="block max-w-40 truncate @min-[104rem]:max-w-72" title={text}>
          {text}
        </span>
      );
    }
    case "dose":
      if (isNoMeds(r)) return "—";
      return (
        <>
          <DoseCell row={r} inline />
          {` · ${medUseLabel(r, useLabels) ?? "use missing"}`}
        </>
      );
    case "compliance":
      if (isNoMeds(r)) return "—";
      return (
        <FieldCell
          label="Compliance"
          value={complianceText(r)}
          state={fieldStates(r.med).compliance}
          strong={affectsDoseMeasures(r.med)}
        />
      );
    case "start":
      return r.fromStart ? "from the start" : <DateCell date={r.start} consent={consent} />;
    case "end":
      return <EndCell row={r} consent={consent} statusShown={statusShown} />;
    case "duration":
      return (
        <>
          {r.med.durationDays !== null ? `${r.med.durationDays} d` : "—"}
          {r.med.durationSource && r.med.durationSource !== "dates" && (
            <span className="hidden text-muted-foreground @min-[104rem]:inline"> ({r.med.durationSource})</span>
          )}
        </>
      );
    case "status":
      return medStatus(r);
  }
}

/* ------------------------------------------------------------------ table */

function SortHeader({
  label,
  sorted,
  onToggle,
  last,
  className,
}: {
  label: string;
  sorted: "asc" | "desc" | false;
  onToggle: () => void;
  last: boolean;
  className?: string;
}) {
  const Icon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
  const next = sorted === "asc" ? "descending" : sorted === "desc" ? "default order" : "ascending";
  return (
    <th
      // The last one has room for the hit area of its button, which would make the table scroll.
      className={cn("py-1.5 font-medium", last ? "pr-1" : "pr-3", className)}
      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-label={`Sort by ${label}, ${next}`}
        className={cn("relative inline-flex items-center gap-1 hover:text-foreground", HIT_AREA, sorted && "text-foreground")}
      >
        {label}
        <Icon className={cn("size-3", !sorted && "opacity-40")} />
      </button>
    </th>
  );
}

/** Shows and hides columns. */
function ColumnsMenu({ shown }: { shown: Record<MedColumnKey, boolean> }) {
  const [choice, setChoice] = useColumnChoice();
  const hidden = OPTIONAL_COLUMNS.filter((k) => !shown[k]).length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="xs">
          <Columns3 aria-hidden /> Columns
          {hidden > 0 && <span className="text-muted-foreground tabular-nums">· {hidden} hidden</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 gap-1 text-xs" aria-label="Columns shown">
        {OPTIONAL_COLUMNS.map((k) => (
          <label key={k} className="flex cursor-pointer items-center gap-2 rounded-sm px-1 py-0.5 hover:bg-muted">
            <input
              type="checkbox"
              className="size-3.5 accent-foreground"
              checked={shown[k]}
              onChange={(e) => setChoice({ ...choice, [k]: e.target.checked })}
            />
            {MED_COLUMNS[k].label}
          </label>
        ))}
        <div className="mt-1 space-y-1.5 border-t px-1 pt-2 text-muted-foreground">
          <p>Columns you haven’t changed here hide when there is no room. The info icon of a row has every value.</p>
          <Button
            variant="outline"
            size="xs"
            className="text-foreground"
            disabled={Object.keys(choice).length === 0}
            title="Show as many columns as fit"
            onClick={() => setChoice({})}
          >
            Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Entries as a table. `toolbar`: shown above it, beside the menu for its columns; without one there is no menu. */
export function MedTable({
  rows,
  isDimmed,
  toolbar,
  ...context
}: {
  rows: TimelineRow[];
  isDimmed: (r: TimelineRow) => boolean;
  toolbar?: ReactNode;
} & CellContext) {
  const [ref, width] = useElementWidth();
  const [choice] = useColumnChoice();
  const shown = visibleColumns(width ?? Infinity, choice);
  // Click on a header: ascending → descending → timeline order. Each table is sorted on its own.
  const table = useTable({
    features: medTableFeatures,
    columns: medTableColumns,
    data: rows,
    getRowId: (r) => r.key,
    enableMultiSort: false,
    state: { columnVisibility: shown },
  });
  const columns = table.getVisibleLeafColumns();

  return (
    // Not measured yet: the columns that fit aren't known, and would change under the reader's eyes.
    <div ref={ref} className={cn("@container space-y-2", width === null && "invisible")}>
      {toolbar !== undefined && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ColumnsMenu shown={shown} />
          {toolbar}
        </div>
      )}
      <div className="overflow-x-auto">
        {/* Too narrow even for the columns that always show: their cells wrap. */}
        <table className="w-full text-xs @min-[45rem]:whitespace-nowrap">
          <thead className="text-left text-muted-foreground">
            <tr className="border-b">
              {columns.map((c, i) => (
                <Fragment key={c.id}>
                  <SortHeader
                    label={MED_COLUMNS[c.id as MedColumnKey].label}
                    sorted={c.getIsSorted()}
                    onToggle={() => c.toggleSorting()}
                    last={i === columns.length - 1}
                    // No wider than its names: the info icon stays next to them.
                    className={c.id === "name" ? "w-px" : undefined}
                  />
                  {c.id === "name" && (
                    <th className="w-px py-1.5 pr-3">
                      <span className="sr-only">Details</span>
                    </th>
                  )}
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {table.getRowModel().rows.map(({ original: r }) => (
              <tr
                key={r.key}
                data-entries={r.key}
                className={cn(
                  "scroll-my-16 transition-opacity",
                  r.flags.length > 0 && "bg-amber-500/5",
                  isDimmed(r) && "opacity-30",
                )}
              >
                {columns.map((c, i) => (
                  <Fragment key={c.id}>
                    <td className={cn("py-1 tabular-nums", i < columns.length - 1 && "pr-3")}>
                      <Cell column={c.id as MedColumnKey} row={r} statusShown={shown.status} {...context} />
                    </td>
                    {c.id === "name" && (
                      <td className="py-1 pr-3">
                        <EntryInfo row={r} {...context} />
                      </td>
                    )}
                  </Fragment>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
