"use client";

import { useTable } from "@tanstack/react-table";
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Columns3, Info } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";
import Link from "@/components/nav/app-link";
import { FOUND, MarkText, MarkWords } from "@/components/mark-text";
import { SearchBox } from "@/components/search-box";
import { TooltipCard } from "@/components/tooltip-card";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { hasWord, searchWords } from "@/lib/match-text";
import {
  cellTexts,
  foundInHidden,
  matchesSearch,
  MED_COLUMNS,
  type MedColumnKey,
  medTableColumns,
  medTableFeatures,
  ongoingUntil,
  OPTIONAL_COLUMNS,
  visibleColumns,
} from "@/lib/medication-table";
import { complianceText, dateText, medUseLabel, rowName } from "@/lib/medication-text";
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
import { LINKED_ROW } from "../equivalents/row-id";
import { type Detail, details, DoseCell, EntryDetails } from "./entry-details";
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

/**
 * Everything the timeline says about an entry, for what the columns of a table have no room for.
 * `found`: the search found something that only this card shows.
 */
function EntryInfo({ row: r, found, meds, consent, useLabels }: { row: TimelineRow; found: boolean } & CellContext) {
  // On the timeline, the bar shows it. Here it goes before the last field, the source form.
  const status: Detail = { label: "Status", value: medStatus(r), state: "known" };
  const info = details(r, consent, useLabels);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Details of ${rowName(r)}${found ? ", with a match" : ""}`}
          className={cn(
            "relative block cursor-help rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
            HIT_AREA,
            found && cn("text-foreground", FOUND),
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
            <div className="mb-1 text-sm font-medium">
              <MarkText>{rowName(r)}</MarkText>
            </div>
            <EntryDetails
              row={r}
              info={[...info.slice(0, -1), status, ...info.slice(-1)]}
              warn="font-medium text-amber-700 dark:text-amber-400"
            />
          </>
        )}
      </TooltipCard>
    </Tooltip>
  );
}

/** Cut off to fit, unless the search found something in it, which could be in the part that is cut off. */
const cutOff = (text: string, words: string[]) =>
  words.some((w) => hasWord(text, w)) ? "whitespace-normal wrap-anywhere" : "truncate";

function NameCell({ row: r, href, words }: { row: TimelineRow; href: string; words: string[] }) {
  return (
    <div className="flex max-w-52 items-center gap-1.5 @max-[45rem]:max-w-32 @min-[104rem]:max-w-76">
      <span
        className={cn("size-2 shrink-0 rounded-sm", isNoMeds(r) && "border border-foreground/60")}
        style={isNoMeds(r) ? undefined : { background: r.family.color }}
        title={isNoMeds(r) ? undefined : r.family.label}
      />
      <Link href={href} prefetch={false} className={cn("min-w-0 hover:underline", cutOff(rowName(r), words))} title={rowName(r)}>
        <MarkText>{rowName(r)}</MarkText>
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
const NoWrap = ({ children }: { children: string }) => (
  <span className="whitespace-nowrap">
    <MarkText>{children}</MarkText>
  </span>
);

/** A date with its study day. Why a date is unknown is in the info card. */
function DateCell({ date: d, consent }: { date: CleanDate; consent: string | null }) {
  if (!d.date)
    return (
      <span title={dateText(d, consent)}>
        <MarkText>unknown</MarkText>
      </span>
    );
  return (
    <>
      <NoWrap>{d.date}</NoWrap>
      {consent && (
        <>
          {" "}
          <NoWrap>{`(${formatStudyDay(studyDay(d.date, consent))})`}</NoWrap>
        </>
      )}
    </>
  );
}

function EndCell({ row: r, consent, statusShown }: { row: TimelineRow; consent: string | null; statusShown: boolean }) {
  if (!r.end.date || !ongoingUntil(r, statusShown)) return <DateCell date={r.end} consent={consent} />;
  const day = consent ? ` (${formatStudyDay(studyDay(r.end.date, consent))})` : "";
  return (
    <span title={`Ongoing as of ${r.end.date}${day}`}>
      <NoWrap>{r.end.date}</NoWrap>{" "}
      <span className="text-muted-foreground">
        <MarkText>ongoing</MarkText>
      </span>
    </span>
  );
}

function Cell({
  column,
  row: r,
  statusShown,
  words,
  consent,
  useLabels,
  hrefs,
}: { column: MedColumnKey; row: TimelineRow; statusShown: boolean; words: string[] } & CellContext): ReactNode {
  switch (column) {
    case "name":
      return <NameCell row={r} href={hrefs[r.key]} words={words} />;
    case "class":
      return (
        <span className="block max-w-40 truncate" title={r.med.medClass}>
          <MarkText>{r.med.medClass}</MarkText>
        </span>
      );
    case "indication": {
      if (isNoMeds(r)) return "—";
      const text = indicationText(r.med);
      if (!text) return <MissingChip label="Indication" strong={false} />;
      return (
        <span className={cn("block max-w-40 @min-[104rem]:max-w-72", cutOff(text, words))} title={text}>
          <MarkText>{text}</MarkText>
        </span>
      );
    }
    case "dose":
      if (isNoMeds(r)) return "—";
      return (
        <>
          <DoseCell row={r} inline />
          {" · "}
          <MarkText>{medUseLabel(r, useLabels) ?? "use missing"}</MarkText>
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
      return r.fromStart ? <MarkText>from the start</MarkText> : <DateCell date={r.start} consent={consent} />;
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
      return <MarkText>{medStatus(r)}</MarkText>;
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
        <Button variant="outline" size="sm">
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

/** Entries as a table. `toolbar`: shown above it, beside the search and the menu for its columns; without one there are none. */
export function MedTable({
  rows,
  isDimmed,
  isLinked,
  toolbar,
  ...context
}: {
  rows: TimelineRow[];
  isDimmed: (r: TimelineRow) => boolean;
  /** The URL points to it. */
  isLinked?: (r: TimelineRow) => boolean;
  toolbar?: ReactNode;
} & CellContext) {
  const [ref, width] = useElementWidth();
  const [choice] = useColumnChoice();
  const shown = visibleColumns(width ?? Infinity, choice);
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const textsOf = (r: TimelineRow) => cellTexts(r, context.consent, context.useLabels);
  // Click on a header: ascending → descending → timeline order. Each table is sorted on its own.
  const table = useTable({
    features: medTableFeatures,
    columns: medTableColumns,
    data: rows,
    getRowId: (r) => r.key,
    enableMultiSort: false,
    // In hidden columns too, and each word can be in another column: so once per row, not per column.
    getColumnCanGlobalFilter: (c) => c.id === "name",
    globalFilterFn: (r, _column, q: string) => matchesSearch(Object.values(textsOf(r.original)), searchWords(q)),
    state: { columnVisibility: shown, globalFilter: query },
  });
  const columns = table.getVisibleLeafColumns();
  const found = table.getRowModel().rows;

  return (
    // Not measured yet: the columns that fit aren't known, and would change under the reader's eyes.
    <div ref={ref} className={cn("@container space-y-2", width === null && "invisible")}>
      {toolbar !== undefined && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <SearchBox label="Search medications" placeholder="Search…" value={query} onChange={setQuery} />
            <ColumnsMenu shown={shown} />
          </div>
          {toolbar}
          <span aria-live="polite" className="text-xs text-muted-foreground tabular-nums">
            {query ? `${found.length} of ${rows.length}` : rows.length} {rows.length === 1 ? "entry" : "entries"}
          </span>
        </div>
      )}
      <MarkWords words={words}>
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
              {found.map(({ original: r }) => (
                <tr
                  key={r.key}
                  data-entries={r.key}
                  className={cn(
                    "scroll-my-16 transition-opacity",
                    r.flags.length > 0 && "bg-amber-500/5",
                    isDimmed(r) && "opacity-30",
                    isLinked?.(r) && LINKED_ROW,
                  )}
                >
                  {columns.map((c, i) => (
                    <Fragment key={c.id}>
                      <td className={cn("py-1 tabular-nums", i < columns.length - 1 && "pr-3")}>
                        <Cell column={c.id as MedColumnKey} row={r} statusShown={shown.status} words={words} {...context} />
                      </td>
                      {c.id === "name" && (
                        <td className="py-1 pr-3">
                          <EntryInfo row={r} found={foundInHidden(r, textsOf(r), shown, words)} {...context} />
                        </td>
                      )}
                    </Fragment>
                  ))}
                </tr>
              ))}
              {query && found.length === 0 && (
                <tr>
                  {/* One more column, for the info icons. */}
                  <td colSpan={columns.length + 1} className="py-4 text-center text-muted-foreground">
                    No medication matches “{query}”.{" "}
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="underline underline-offset-2 hover:text-foreground"
                    >
                      Clear
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </MarkWords>
    </div>
  );
}
