"use client";

import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Info, RotateCcw, X } from "lucide-react";
import { type CSSProperties, Fragment, type PointerEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "@/components/nav/app-link";
import { PressButton } from "@/components/press-button";
import { TooltipCard } from "@/components/tooltip-card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { findDrug } from "@/lib/equivalents-usage";
import { eventShortLabel } from "@/lib/events";
import { fmtNum, humanize } from "@/lib/format";
import {
  type AgeReference,
  type DoseTable,
  EXPOSURE_CLASSES,
  type ExposureClass,
  exposureCurve,
  exposureOf,
  isInconclusive,
  measuresAt,
  prepareMeds,
} from "@/lib/medication-exposure";
import {
  complianceRange,
  doseKey,
  doseLevels,
  type Extent,
  hitPadding,
  type Lane as LaneData,
  mergeOrder,
  orderLanes,
  packLines,
  rowExtent,
  type LaneSection,
  toLanes,
  toSections,
} from "@/lib/medication-lanes";
import {
  affectsDoseMeasures,
  type Chip,
  clampDate,
  clampRange,
  type ClassFamily,
  classFamily,
  type CleanDate,
  compareByTimeline,
  countedFrom,
  effectiveDailyDose,
  FAMILY_ORDER,
  type FieldState,
  fieldStates,
  formatDays,
  formatStudyDay,
  type Gap,
  groupVisitsByDate,
  type Highlight,
  indicationText,
  isIntermittent,
  isNoMeds,
  type LastUpdates,
  matchesHighlight,
  type MedSortKey,
  medStatus,
  noMedsPeriods,
  outsideWindow,
  placeChip,
  placeChips,
  type SortDir,
  shortIndication,
  sortMedRows,
  spanDays,
  positionPct,
  studyDay,
  type SubjectMedications,
  type TimelineRow,
  timeTicks,
  timeWindow,
  visitContext,
  type VisitGroup,
  type Window,
} from "@/lib/medications";
import type { VisitDate } from "@/lib/queries/medications";
import { routes } from "@/lib/routes";
import { revealFirst } from "@/lib/scroll-to";
import { cn, HIT_AREA } from "@/lib/utils";
import { DailyDose } from "./daily-dose";
import { DateSlider } from "./date-slider";
import { EquivalentIcon, equivalentText } from "./equivalent-icon";
import { ExposureCurve } from "./exposure-curve";
import { ExposureLegend } from "./exposure-legend";
import { ExposurePanel, type Jump, type RangeLength } from "./exposure-panel";
import { HitArea } from "./hit-area";
import { barFill, countGaps, FieldCell, FILLS, GapSummary, isUnknownMed, MissingChip, TOOLTIP_WARN } from "./gaps";
import { LastUpdated, NO_DATA_SHADE } from "./last-updated";
import { Legend } from "./legend";
import { NoMedsDetails, NoMedsList, NoMedsRow } from "./no-meds-row";
import { SortableLanes } from "./sortable-lanes";
import { LANE_REM, LINE_REM, TRACK_LABEL, TRACK_LABEL_TEXT, TrackLabels } from "./track-labels";
import { useTrackWidth } from "./use-track-width";
import { useViewState } from "./use-view-state";
import { ViewRange } from "./view-range";

/**
 * Label column, and the name, dose and compliance inside it. `fits`: from the
 * width at which the box doesn't have to scroll sideways (label column + 32rem),
 * it isn't a scroll container, or the axis would stick to it and not to the page,
 * below the header of the app (3rem).
 */
const LABEL_LAYOUT = {
  narrow: {
    vars: { "--label-w": "24rem", "--label-cols": "minmax(0,1fr) 4.25rem 3rem" },
    fits: "@min-[56rem]:overflow-clip @min-[56rem]:[--axis-top:3rem]",
  },
  /** Room for "7.5 mg × 10/mo" on one line, and for a compliance range: "95% to 99%". */
  wide: {
    vars: { "--label-w": "29rem", "--label-cols": "minmax(0,1fr) 7rem 6.5rem" },
    fits: "@min-[61rem]:overflow-clip @min-[61rem]:[--axis-top:3rem]",
  },
} as const;
const LABEL_COLS = "var(--label-cols)";
/** Widths of the chips on the axis, and half that of a tick label, in px. */
const CONSENT_CHIP_PX = 96;
const DATE_CHIP_PX = 76;
/** Fits "day −4120". */
const DAY_CHIP_PX = 66;
/** Added to a chip by the arrow for a date outside the window. */
const ARROW_PX = 14;
const TICK_PX = 22;
/** The header of the app covers the top of the page. */
const APP_HEADER_PX = 48;

const visitLabel = (g: VisitGroup) => g.events.map(eventShortLabel).join(" · ");

/** Code first: the names of the special codes are long and get truncated. */
const rowName = (r: TimelineRow) => (isUnknownMed(r) ? `${r.med.medId}: ${r.med.medName}` : r.med.medName);
/** The latest entry names its lane. */
const laneName = ({ rows }: LaneData) => rowName(rows[rows.length - 1]);

interface Props {
  data: SubjectMedications;
  updates: LastUpdates;
  today: string;
  consent: string | null;
  visits: VisitDate[];
  age: AgeReference | null;
  /** med_use code -> dictionary label. */
  useLabels: Record<string, string>;
  /** medKey -> the entry's variable in its source form. */
  hrefs: Record<string, string>;
}

/** Length of the selected range. `start`: the first day that counts, see countedFrom. */
function rangeLength(rows: TimelineRow[], from: string | null, start: string | null, date: string): RangeLength | null {
  // Without a chosen start, there is nothing to count up to the first record.
  if (!start || (!from && !rows.some((r) => r.start.date && r.start.date <= date))) return null;
  const title = from
    ? "Days in the selected range, first and last included"
    : `Days from the first record (${start}) to the end of the range, both included` +
      (rows.some((r) => !r.start.date) ? ".\nRecords with an unknown start may be earlier." : "");
  return { text: formatDays(spanDays({ start, end: date })), title };
}

export function MedicationTimeline({ data, updates, today, consent, visits, age, useLabels, hrefs }: Props) {
  const updated = updates.current;
  // The selected range (`from`, `to`) is what the measures are computed for, independent of what is shown.
  const [{ from: pickedFrom, to: picked, full, view, table }, update] = useViewState();
  const onDate = (d: string) => update({ to: d === consent ? null : d });
  const onFrom = (d: string | null) => update({ from: d });
  const [gap, setGap] = useState<Gap | null>(null);
  const [families, setFamilies] = useState<string[]>([]);
  const [hideOthers, setHideOthers] = useState(false);
  /** Lane keys by section, where the user changed the order. */
  const [orders, setOrders] = useState<Partial<Record<LaneSection["key"], string[]>>>({});
  /** Class under the pointer in the legend. */
  const [hovered, setHovered] = useState<string | null>(null);
  const [noMedsInTable, setNoMedsInTable] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const [trackRef, trackPx] = useTrackWidth();
  const placed = data.rows.filter((r) => r.kind !== "undated");
  const undated = data.rows.filter((r) => r.kind === "undated");
  // Without a consent date there is no study window.
  const zoomable = full || !consent;
  const [study, bounds] = useMemo(() => {
    const dates = [...visits.map((v) => v.date), ...(updated ? [updated] : [])];
    return [false, true].map((all) => timeWindow(data.rows, consent, dates, all));
  }, [data.rows, consent, visits, updated]);
  const w = useMemo(() => (!zoomable ? study : view ? clampRange(view, bounds) : bounds), [zoomable, study, view, bounds]);
  /** On the timeline, or listed when undated or when there is no timeline. */
  const [noMedsBars, noMedsListed] = useMemo(() => {
    const periods = noMedsPeriods(data.noMeds);
    const drawn = data.rows.some((r) => r.kind !== "undated") ? periods.filter((p) => p.rows[0].kind !== "undated") : [];
    return [drawn, periods.filter((p) => !drawn.includes(p))];
  }, [data]);
  // Every entry, unlike on the timeline, where equal periods are one bar.
  const tableRows = useMemo(
    () => (noMedsInTable ? [...data.rows, ...data.noMeds].sort(compareByTimeline) : data.rows),
    [data, noMedsInTable],
  );
  const ownFamilies = FAMILY_ORDER.filter((f) => data.rows.some((r) => r.family.key === f.key));
  const ongoing = placed.filter((r) => r.ongoing).length;
  const gapCounts = countGaps(data.rows);
  const toCheck = data.rows.filter((r) => isUnknownMed(r) || r.flags.length > 0).length;
  // Each is ignored for a subject without that gap or class, or every entry would be dimmed.
  const selectedFamilies = ownFamilies.filter((f) => families.includes(f.key));
  const selection: Highlight = { gap: gap && gapCounts[gap].n > 0 ? gap : null, families: selectedFamilies.map((f) => f.key) };
  /** Entries of the classes that aren't selected. */
  const others = selectedFamilies.length > 0 ? data.rows.filter((r) => !selection.families.includes(r.family.key)).length : 0;
  const hiding = hideOthers && others > 0;
  /** "No meds" entries have a switch of their own, in the table. */
  const isShown = (r: TimelineRow) => !hiding || isNoMeds(r) || selection.families.includes(r.family.key);
  const shownUndated = undated.filter(isShown);
  // Pointing at a class only dims the others: what is selected, and so the place of every row, stays.
  // Not for a hidden class, as nothing would be left undimmed.
  const highlight: Highlight =
    hovered && (!hiding || selection.families.includes(hovered)) ? { ...selection, families: [hovered] } : selection;
  const isDimmed = (r: TimelineRow) => !matchesHighlight(r, highlight);

  // Derived measures on the selected date (consent, study day 1, until one is picked).
  // Clamped to the whole history, not to the window: what is shown must not change a measure.
  const [date, from] = useMemo(() => {
    const end = clampDate(picked ?? consent ?? bounds.end, bounds);
    // Clamped on read, so the start comes back when the date is moved past it again.
    const start = pickedFrom && pickedFrom > bounds.start ? clampDate(pickedFrom, { start: bounds.start, end }) : null;
    return [end, start];
  }, [picked, pickedFrom, consent, bounds]);
  const prepared = useMemo(() => prepareMeds(data.rows.map((r) => r.med)), [data.rows]);
  // Undated past medications count from consent on: before it, they may not have started yet.
  const exposureOpts = useMemo(() => ({ undatedFrom: consent, from }), [consent, from]);
  const measures = measuresAt(prepared, date, age, exposureOpts);
  // Only for the classes the subject has records of.
  const curves = useMemo(
    () =>
      EXPOSURE_CLASSES.filter((c) => prepared.byClass[c.key].length > 0).map((c) => ({
        ...c,
        points: exposureCurve(prepared, c.key, w, table, exposureOpts),
      })),
    [prepared, w, table, exposureOpts],
  );

  const rangeStart = countedFrom(data.rows, from, date);
  const length = rangeLength(data.rows, from, rangeStart, date);

  if (data.rows.length === 0 && data.noMeds.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        No medication data for this subject in <code>forms_derived.medication_data</code>.
      </div>
    );
  }

  const inWindow = (d: string) => outsideWindow(d, w) === null;
  const jumps: Jump[] = [
    ...(consent ? [{ key: "consent", label: "Consent", date: consent }] : []),
    ...visits.map((v) => ({ key: v.event, label: eventShortLabel(v.event), date: v.date })),
  ];
  const visitGroups = groupVisitsByDate(visits);
  const shownVisitGroups = visitGroups.filter((g) => inWindow(g.date));
  // With a 777 / 888 record, the measures of a class without records can still be NA.
  const neverUsed = (cls: ExposureClass) => prepared.byClass[cls].length === 0 && prepared.inconclusive.length === 0;
  // Full history (all there is without a consent date) has the bars of past entries, so a drug is followed in one row.
  const sections = toSections(placed, zoomable, selection.families).map((s) => {
    const lanes = orderLanes(s.lanes, orders[s.key] ?? []);
    return { ...s, lanes, reordered: lanes.some((l, i) => l !== s.lanes[i]) };
  });
  const pinned = sections.filter((s) => s.key === "selected");
  const unpinned = hiding ? [] : sections.filter((s) => s.key !== "selected");
  const reordered = [...pinned, ...unpinned].some((s) => s.reordered);
  const shownCurves = hiding ? curves.filter((c) => selection.families.includes(classFamily(c.medClass).key)) : curves;
  // Judged on the merged rows, which need the most room: the columns must not change with the view.
  const labelLayout = LABEL_LAYOUT[toLanes(placed).some(needsWideColumns) ? "wide" : "narrow"];

  /** Dims every entry that doesn't match. A match can be far down, and the page would look all dimmed: goes to it. */
  const onHighlight = (next: Highlight) => {
    // Rendered before looking for the match: the rows of a class move when it is selected.
    flushSync(() => {
      setGap(next.gap);
      setFamilies(next.families);
      setHovered(null);
      // Or the next class to be selected would make the rest disappear.
      if (next.families.length === 0) setHideOthers(false);
    });
    if (!root.current || (!next.gap && next.families.length === 0)) return;
    const matches = new Set(data.rows.filter((r) => matchesHighlight(r, next)).map((r) => r.key));
    const rows = [...root.current.querySelectorAll<HTMLElement>("[data-entries]")];
    revealFirst(
      rows.filter((el) => el.dataset.entries!.split(" ").some((key) => matches.has(key))),
      Math.max(APP_HEADER_PX, root.current.querySelector("[data-axis]")?.getBoundingClientRect().bottom ?? 0),
    );
  };
  const familyNames = selectedFamilies.map((f) => f.label).join(", ");
  const highlightText = (classes: string) => [classes, selection.gap && `missing ${selection.gap}`].filter(Boolean).join(" · ");

  const section = (g: LaneSection) => (
    <section key={g.key}>
      <div className={SECTION_HEADER}>
        {g.key === "all" && pinned.length > 0 ? "Other medications (past and during study)" : SECTION_LABELS[g.key]}
        {g.key === "selected" && `: ${familyNames}`}{" "}
        <span className="font-normal text-muted-foreground">
          ({entriesText(g.lanes.length, g.entries)}){g.key === "past" && updates.past && ` · last updated ${updates.past}`}
          {(g.key === "all" || (g.key === "selected" && g.lanes.some((l) => l.rows.some((r) => r.group === "past")))) &&
            updates.past &&
            ` · past medications last updated ${updates.past}`}
        </span>
      </div>
      <SortableLanes
        id={`medications-${g.key}`}
        lanes={g.lanes}
        nameOf={laneName}
        onOrder={(keys) => setOrders((all) => ({ ...all, [g.key]: mergeOrder(all[g.key] ?? [], keys) }))}
      >
        {(l) => (
          <Lane
            lane={l}
            w={w}
            trackPx={trackPx}
            consent={consent}
            useLabels={useLabels}
            hrefs={hrefs}
            table={table}
            isDimmed={isDimmed}
          />
        )}
      </SortableLanes>
    </section>
  );

  return (
    <div ref={root} className="@container space-y-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
        {/* Without a timeline or a study window, it would do nothing. */}
        {placed.length > 0 && consent && (
          <label className="flex cursor-pointer items-center gap-2">
            <Switch checked={full} onCheckedChange={(on) => update({ full: on })} />
            Full history
          </label>
        )}
        <span className="text-xs text-muted-foreground">
          {[
            placed.length > 0 && `${placed.length} on timeline · ${ongoing} ongoing`,
            undated.length > 0 && `${undated.length} undated`,
            consent ? `consent ${consent} (day 1)` : "no consent date",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <LastUpdated updates={updates} consent={consent} visits={visits.map((v) => v.date)} today={today} />
        {data.rows.length > 0 && (
          <GapSummary
            counts={gapCounts}
            toCheck={toCheck}
            selected={selection.gap}
            onSelect={(g) => onHighlight({ ...selection, gap: g })}
          />
        )}
      </div>

      {data.rows.length > 0 && (
        <ExposurePanel
          date={date}
          from={from}
          length={length}
          bounds={bounds}
          consent={consent}
          jumps={jumps}
          context={visitContext(visitGroups, date, visitLabel)}
          neverUsed={{ ap: neverUsed("ap"), bzd: neverUsed("bzd"), ad: neverUsed("ad") }}
          measures={measures}
          table={table}
          onDate={onDate}
          onFrom={onFrom}
          onTable={(t) => update({ table: t })}
        />
      )}

      {ownFamilies.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <ClassLegend
            families={ownFamilies}
            rows={data.rows}
            selected={selection.families}
            onSelect={(keys) => onHighlight({ ...selection, families: keys })}
            onHover={setHovered}
          />
          {others > 0 && (
            <label
              className="flex cursor-pointer items-center gap-2 px-2"
              title="Only changes what is shown: the exposure measures always count every entry"
            >
              <Switch size="sm" checked={hideOthers} onCheckedChange={setHideOthers} />
              Hide other classes
            </label>
          )}
          {/* Not in the timeline, where it would be on every screenshot of it. */}
          {reordered && (
            <Button size="xs" variant="ghost" title="Sort the medications by start date again" onClick={() => setOrders({})}>
              <RotateCcw aria-hidden /> Reset order
            </Button>
          )}
          <Legend rows={data.rows} updated={updated} table={table} />
          {selectedFamilies.length > 0 && selection.gap && !data.rows.some((r) => matchesHighlight(r, selection)) && (
            <span role="status" className="ml-2.5 font-medium">
              No {selectedFamilies.length === 1 ? `${familyNames.toLowerCase()} entries` : "entries of the selected classes"} with
              missing {selection.gap}
            </span>
          )}
        </div>
      )}

      {placed.length > 0 && (
        // Its tooltips cover rows: only on a bar that the pointer rests on, not on each one it passes.
        <TooltipProvider delayDuration={300} skipDelayDuration={0}>
          <div
            className={cn("overflow-x-auto rounded-lg border *:min-w-[calc(var(--label-w)+32rem)]", labelLayout.fits)}
            style={labelLayout.vars as CSSProperties}
          >
            {/* Not in the box below: its scale is another one, so the guides and the date line must not cross it. */}
            {zoomable && (
              <ViewRange
                view={w}
                bounds={bounds}
                lanes={[...pinned, ...unpinned].flatMap((s) => s.lanes)}
                isDimmed={isDimmed}
                consent={consent}
                date={date}
                countedFrom={rangeStart}
                onView={(v) => update({ view: v })}
              />
            )}
            {/* The margin keeps a focused link clear of the header and the axis. */}
            <div className="relative [&_[data-entries]]:scroll-mt-44 [&_[data-entries]]:scroll-mb-4 [&_a]:scroll-mt-44">
              {/* Before the rows, so that the bars are drawn over them. Same box as the bar tracks, which have mx-2. */}
              <div ref={trackRef} className={GUIDES} style={GUIDES_LEFT} aria-hidden>
                {updated && updated < w.end && (
                  <div
                    className={cn(
                      "absolute inset-y-0 right-0",
                      inWindow(updated) && "border-l border-foreground/60",
                      NO_DATA_SHADE,
                    )}
                    style={{ left: `${Math.max(0, positionPct(updated, w))}%` }}
                  />
                )}
                {consent && inWindow(consent) && (
                  <div
                    className="absolute inset-y-0 border-l-2 border-foreground/60"
                    style={{ left: `${positionPct(consent, w)}%` }}
                  />
                )}
                {shownVisitGroups.map((g) => (
                  <div
                    key={g.date}
                    className="absolute inset-y-0 border-l border-dashed border-foreground/20"
                    style={{ left: `${positionPct(g.date, w)}%` }}
                  />
                ))}
              </div>
              <Axis
                date={date}
                from={from}
                length={length}
                w={w}
                consent={consent}
                visits={shownVisitGroups}
                highlight={highlightText(selectedFamilies.length > 2 ? `${selectedFamilies.length} classes` : familyNames)}
                highlightTitle={highlightText(familyNames)}
                onClearHighlight={() => onHighlight({ gap: null, families: [] })}
              >
                <DateSlider
                  date={date}
                  from={from}
                  countedFrom={rangeStart}
                  w={w}
                  consent={consent}
                  onChange={onDate}
                  onFrom={onFrom}
                />
              </Axis>
              {pinned.map(section)}
              {noMedsBars.length > 0 && !hiding && (
                <>
                  {/* Or it would look like one of the selected rows. */}
                  {pinned.length > 0 && <div className={SECTION_HEADER}>Reported no medications</div>}
                  <NoMedsRow
                    periods={noMedsBars}
                    meds={placed}
                    w={w}
                    trackPx={trackPx}
                    consent={consent}
                    hrefs={hrefs}
                    dimmed={highlight.gap !== null || highlight.families.length > 0}
                  />
                </>
              )}
              {unpinned.map(section)}
              {/* The switch can be scrolled out of view, and hidden entries must not pass for missing ones. */}
              {hiding && (
                <div className="flex items-center gap-2 border-t px-3 py-1.5 text-xs text-muted-foreground">
                  {others} {others === 1 ? "entry" : "entries"} of other classes
                  {noMedsBars.length > 0 && " and the “No medications” row"} hidden
                  <Button size="xs" variant="outline" onClick={() => setHideOthers(false)}>
                    Show
                  </Button>
                </div>
              )}
              {shownCurves.length > 0 && (
                <section>
                  <div className="border-t bg-muted/50 text-xs font-medium">
                    {/* Only as wide as the label column: the lines through dates must not cross the legend. */}
                    <div className="w-(--label-w) space-y-1 px-3 py-1.5">
                      <div>Exposure over time</div>
                      <ExposureLegend
                        curves={shownCurves.map((c) => ({
                          color: classFamily(c.medClass).color,
                          points: from ? c.points.filter((p) => p.date >= from) : c.points,
                        }))}
                      />
                    </div>
                  </div>
                  {shownCurves.map((s) => {
                    const { key, color } = classFamily(s.medClass);
                    const unit = `${s.reference}-eq. mg`;
                    const note = s.key !== "ap" ? "" : table === "leucht" ? " (Leucht)" : " (standard)";
                    const exposure = exposureOf(measures, s.key, table);
                    return (
                      <div
                        key={s.key}
                        className={cn(
                          "transition-opacity",
                          highlight.families.length > 0 && !highlight.families.includes(key) && "opacity-30",
                        )}
                      >
                        <DailyDose
                          title={s.label}
                          unit={`${unit} / day${note}`}
                          color={color}
                          points={s.points}
                          exposure={exposure}
                          w={w}
                          onDate={onDate}
                        />
                        <ExposureCurve
                          title={s.label}
                          unit={`${unit}${note}`}
                          color={color}
                          points={s.points}
                          exposure={exposure}
                          date={date}
                          from={from}
                          w={w}
                          onDate={onDate}
                        />
                      </div>
                    );
                  })}
                </section>
              )}
              <DateLine date={date} from={from} w={w} />
            </div>
          </div>
        </TooltipProvider>
      )}

      {shownUndated.length > 0 && (
        <Section
          title={`Undated entries (${shownUndated.length})`}
          note="No usable start or end date, so they can't be placed on the timeline."
        >
          <MedTable
            rows={shownUndated}
            meds={data.rows}
            consent={consent}
            useLabels={useLabels}
            hrefs={hrefs}
            isDimmed={isDimmed}
          />
        </Section>
      )}

      {noMedsListed.length > 0 && (
        <Section title="Reported no medications">
          <NoMedsList periods={noMedsListed} hrefs={hrefs} />
        </Section>
      )}

      {placed.length > 0 && (
        <details className="text-sm">
          <summary className={cn("relative w-fit cursor-pointer text-xs text-muted-foreground", HIT_AREA)}>Table view</summary>
          <div className="mt-2 space-y-2">
            {data.noMeds.length > 0 && (
              <label className="flex w-fit cursor-pointer items-center gap-2 text-xs">
                <Switch size="sm" checked={noMedsInTable} onCheckedChange={setNoMedsInTable} />
                Show “no meds” entries
                <span className="text-muted-foreground tabular-nums">({data.noMeds.length})</span>
              </label>
            )}
            <MedTable
              rows={tableRows.filter(isShown)}
              meds={data.rows}
              consent={consent}
              useLabels={useLabels}
              hrefs={hrefs}
              isDimmed={isDimmed}
            />
          </div>
        </details>
      )}
    </div>
  );
}

const GUIDES = "pointer-events-none absolute top-0 right-2 bottom-0";
const GUIDES_LEFT = { left: "calc(var(--label-w) + 0.5rem)" };

/** The selected date, and a thinner line for the start of the range if one is set, over the full height of its container. */
function DateLine({ date, from, w }: { date: string; from: string | null; w: Window }) {
  const line = "absolute inset-y-0 -translate-x-1/2 bg-(--viz-8)";
  return (
    <div className={GUIDES} style={GUIDES_LEFT} aria-hidden>
      {from && !outsideWindow(from, w) && (
        <div className={cn(line, "w-px opacity-60")} style={{ left: `${positionPct(from, w)}%` }} />
      )}
      {!outsideWindow(date, w) && <div className={cn(line, "w-0.5")} style={{ left: `${positionPct(date, w)}%` }} />}
    </div>
  );
}

const SECTION_HEADER = "border-t bg-muted/50 px-3 py-1 text-xs font-medium";
const SECTION_LABELS: Record<LaneSection["key"], string> = {
  selected: "Selected classes",
  current: "During study (screening onward)",
  past: "Past (before screening)",
  all: "All medications (past and during study)",
};

/** "5 entries in 4 rows", or only the number when each has its own. */
const entriesText = (rows: number, entries: number) =>
  rows === entries ? String(entries) : `${entries} entries in ${rows} ${rows === 1 ? "row" : "rows"}`;

/** The pointer has to rest on a class this long, so that the timeline doesn't flicker on the way across the legend. */
const HOVER_DELAY_MS = 100;

/**
 * Class colors. Selecting classes moves their rows to the top and dims every other
 * entry. Pointing at one highlights only that class for the moment.
 */
function ClassLegend({
  families,
  rows,
  selected,
  onSelect,
  onHover,
}: {
  families: ClassFamily[];
  rows: TimelineRow[];
  /** ClassFamily keys */
  selected: string[];
  onSelect: (families: string[]) => void;
  onHover: (family: string | null) => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Next.js keeps pages that were left (e.g. by a shortcut, with the pointer still on a class).
  useLayoutEffect(
    () => () => {
      clearTimeout(timer.current);
      onHover(null);
    },
    [onHover],
  );
  // Not for touch, where a tap would leave the class highlighted.
  const hover = (family: string | null) => (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onHover(family), HOVER_DELAY_MS);
  };
  const select = (next: string[]) => {
    clearTimeout(timer.current);
    onSelect(next);
  };
  return (
    // Its buttons wrap together with what follows them.
    <div className="contents" role="group" aria-label="Medication classes to show first">
      {families.map((f) => {
        const pressed = selected.includes(f.key);
        return (
          <PressButton
            key={f.key}
            pressed={pressed}
            title={pressed ? "Click to remove it from the selected classes" : "Click to move its entries to the top"}
            onClick={() => select(pressed ? selected.filter((k) => k !== f.key) : [...selected, f.key])}
            onPointerEnter={hover(f.key)}
            onPointerLeave={hover(null)}
          >
            <span className="size-2.5 rounded-sm" style={FILLS[f.key === "unknown" ? "hatched" : "solid"](f.color)} aria-hidden />
            {f.label} <span className="font-normal tabular-nums">{rows.filter((r) => r.family.key === f.key).length}</span>
          </PressButton>
        );
      })}
      {selected.length > 0 && (
        <Button size="xs" variant="ghost" aria-label="Clear the selected classes" onClick={() => select([])}>
          <X aria-hidden /> Clear
        </Button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ axis */

const chipStyle = ({ pct, align }: Chip): CSSProperties => ({ left: `${pct}%`, transform: `translateX(${-align * 100}%)` });

/** Marks a value of the selected date on the axis. */
const DATE_CHIP =
  "z-[1] rounded border border-(--viz-8) bg-background px-1 font-medium whitespace-nowrap text-foreground tabular-nums";
/** The same for the start of the selected range. */
const START_CHIP = cn(DATE_CHIP, "border-dashed");

const START_TITLE = "Start of the selected range";

/** A date outside the window is marked at the edge, with an arrow in its direction. */
const withArrow = (text: string, side: ReturnType<typeof outsideWindow>) =>
  side === "before" ? `← ${text}` : side === "after" ? `${text} →` : text;

function Axis({
  date,
  from,
  length,
  w,
  consent,
  visits,
  highlight,
  highlightTitle,
  onClearHighlight,
  children,
}: {
  date: string;
  from: string | null;
  length: RangeLength | null;
  w: Window;
  consent: string | null;
  visits: VisitGroup[];
  /** What is highlighted, as text. Empty = nothing. */
  highlight: string;
  /** The same with every class by name. */
  highlightTitle: string;
  onClearHighlight: () => void;
  children: React.ReactNode;
}) {
  const [trackRef, trackPx] = useTrackWidth();
  const ticks = timeTicks(w, trackPx);
  const toPct = (px: number) => (px / trackPx) * 100;
  /** Whether a tick label would touch one of the chips. */
  const covered = (chips: (Chip | null)[], d: string) => {
    const pct = positionPct(d, w);
    return chips.some((c) => c && pct > c.span[0] - toPct(TICK_PX) && pct < c.span[1] + toPct(TICK_PX));
  };
  const consentVisible = consent !== null && !outsideWindow(consent, w);
  /** A date outside the window is at the edge. */
  const mark = (d: string) => {
    const side = outsideWindow(d, w);
    const day = consent ? withArrow(formatStudyDay(studyDay(d, consent)), side) : null;
    // On consent, its own chip gives the day.
    const onConsent = consentVisible && d === consent;
    const pct = positionPct(clampDate(d, w), w);
    const width = (px: number) => toPct(px + (side ? ARROW_PX : 0));
    return {
      text: withArrow(d, side),
      day,
      onConsent,
      dateChip: { pct, width: width(DATE_CHIP_PX) },
      dayChip: { pct, width: width(onConsent ? CONSENT_CHIP_PX : DAY_CHIP_PX) },
    };
  };
  const end = mark(date);
  // A range of one day only has its end marked.
  const start = from && from !== date ? mark(from) : null;
  const dates = placeChips(start && start.dateChip, end.dateChip);
  const days = placeChips(start && start.dayChip, end.dayChip);
  const freeConsent = consentVisible ? placeChip({ pct: positionPct(consent, w), width: toPct(CONSENT_CHIP_PX) }) : null;
  // Near a selected day there is no room for both: the selected one counts.
  const hidesConsent = (c: Chip | null) =>
    !!c && !!freeConsent && c.span[0] <= freeConsent.span[1] && c.span[1] >= freeConsent.span[0];
  const consentChip = end.onConsent
    ? days.end
    : start?.onConsent
      ? days.start
      : hidesConsent(days.start) || hidesConsent(days.end)
        ? null
        : freeConsent;
  return (
    // The shadow is an edge for the rows that scroll behind it, on the border of the first one.
    <div data-axis className="sticky top-(--axis-top,0) z-10 bg-background text-[11px] shadow-[0_1px_0_var(--border)]">
      {/* First, so that the labels are drawn over it. */}
      <DateLine date={date} from={from} w={w} />
      <AxisRow
        label="Date"
        // The buttons that set the highlight can be scrolled out of view, this one can't.
        action={
          highlight && (
            <Button
              size="xs"
              variant="secondary"
              className="h-5 min-w-0 shrink font-normal"
              aria-label={`Clear the highlight: ${highlightTitle}`}
              title={`Clear the highlight: ${highlightTitle}`}
              onClick={onClearHighlight}
            >
              <span className="truncate">{highlight}</span>
              <X aria-hidden />
            </Button>
          )
        }
      >
        {ticks
          .filter((t) => !covered([dates.start, dates.end], t.date))
          .map((t) => (
            <span
              key={t.date}
              className="absolute -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${positionPct(t.date, w)}%` }}
            >
              {t.label}
            </span>
          ))}
        {start && dates.start && (
          <span className={cn("absolute -top-0.5", START_CHIP)} style={chipStyle(dates.start)} title={START_TITLE}>
            {start.text}
          </span>
        )}
        <span className={cn("absolute -top-0.5", DATE_CHIP)} style={chipStyle(dates.end)}>
          {end.text}
        </span>
      </AxisRow>
      <AxisRow label="Study day" muted>
        {consent &&
          ticks
            // keep tick labels clear of the chips
            .filter((t) => !covered([days.start, days.end, consentChip], t.date))
            .map((t) => (
              <span
                key={t.date}
                className="absolute -translate-x-1/2 whitespace-nowrap tabular-nums"
                style={{ left: `${positionPct(t.date, w)}%` }}
              >
                {studyDay(t.date, consent)}
              </span>
            ))}
        {start?.day && !start.onConsent && days.start && (
          <span className={cn("absolute -top-0.5", START_CHIP)} style={chipStyle(days.start)} title={START_TITLE}>
            {start.day}
          </span>
        )}
        {end.day && !end.onConsent && (
          <span className={cn("absolute -top-0.5", DATE_CHIP)} style={chipStyle(days.end)}>
            {end.day}
          </span>
        )}
        {consentChip && (
          <span
            className={cn(
              "absolute -top-0.5 rounded border bg-foreground px-1 font-medium whitespace-nowrap text-background",
              end.onConsent ? "border-(--viz-8)" : start?.onConsent ? "border-dashed border-(--viz-8)" : "border-foreground",
            )}
            style={chipStyle(consentChip)}
            title={`Consent ${consent}`}
          >
            Consent · day 1
          </span>
        )}
        {!consent && <span className="text-muted-foreground">no consent date</span>}
      </AxisRow>
      <AxisRow label="Visits" muted tall>
        {visits.map((g, i) => (
          <span
            key={g.date}
            className={cn(
              "absolute -translate-x-1/2 whitespace-nowrap",
              i % 2 ? "top-4" : "top-0",
              g.date === date ? cn(DATE_CHIP, "leading-3.5") : g.date === from ? cn(START_CHIP, "leading-3.5") : "bg-background",
            )}
            style={{ left: `${positionPct(g.date, w)}%` }}
            title={`${g.events.join(", ")}: ${g.date}${consent ? ` (${formatStudyDay(studyDay(g.date, consent))})` : ""}`}
          >
            {visitLabel(g)}
          </span>
        ))}
      </AxisRow>
      <div className="grid" style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}>
        <div
          className="grid items-center gap-x-2 px-3 py-1.5 font-medium text-muted-foreground"
          style={{ gridTemplateColumns: LABEL_COLS }}
        >
          <span className="flex gap-2 whitespace-nowrap">
            Selected range (drag)
            {length && (
              <span className="font-normal text-foreground tabular-nums" title={length.title}>
                {length.text}
              </span>
            )}
          </span>
          <span className="text-right">Dose</span>
          <span className="text-right" title="Compliance">
            Compl.
          </span>
        </div>
        <div ref={trackRef} className="relative mx-2 h-7">
          {children}
        </div>
      </div>
    </div>
  );
}

function AxisRow({
  label,
  action,
  children,
  muted,
  tall,
}: {
  label: string;
  /** Beside the label. */
  action?: React.ReactNode;
  children: React.ReactNode;
  muted?: boolean;
  tall?: boolean;
}) {
  return (
    <div className="grid border-b" style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}>
      <div className={cn("flex min-w-0 justify-between gap-4 px-3", action ? "items-center" : "py-1")}>
        <span className="font-medium text-muted-foreground">{label}</span>
        {action}
      </div>
      <div className={cn("relative mx-2", tall ? "h-9" : "h-6", muted && "text-muted-foreground")}>
        <div className="absolute inset-0 top-1">{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ rows */

function medUseLabel(r: TimelineRow, useLabels: Record<string, string>): string | null {
  if (fieldStates(r.med).use === "missing") return null;
  return r.med.use === 1 ? "daily" : r.med.use === 2 ? "intermittent" : (useLabels[String(r.med.use)] ?? String(r.med.use));
}

function dateText(d: CleanDate, consent: string | null): string {
  if (d.date) return consent ? `${d.date} (${formatStudyDay(studyDay(d.date, consent))})` : d.date;
  if (d.reason) return `unknown: ${d.reason}, recorded as ${d.raw}`;
  return "unknown";
}

/** Dose and compliance as shown in the columns. Empty when not known. */
const doseText = (r: TimelineRow) => (r.med.dosage === null ? "" : `${fmtNum(r.med.dosage)} mg`);
const fmtAverage = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 3 });
const complianceText = (r: TimelineRow) => (r.med.compliance === null ? "" : `${fmtNum(r.med.compliance)}%`);

/** The dose; for intermittent use this is the dose per intake, so its frequency goes with it. */
function DoseCell({ row: r, inline }: { row: TimelineRow; inline?: boolean }) {
  const f = fieldStates(r.med);
  const strong = affectsDoseMeasures(r.med);
  const Tag = inline ? "span" : "div";
  return (
    <>
      <FieldCell label="Dose" value={doseText(r)} state={f.dose} strong={strong} />
      {isIntermittent(r.med) && (
        <Tag
          className={cn("whitespace-nowrap text-muted-foreground tabular-nums", inline ? "ml-1" : "text-[11px] leading-tight")}
        >
          × {f.frequency === "known" ? r.med.frequencyPerMonth : <MissingChip label="Frequency" strong={strong} />}/mo
        </Tag>
      )}
    </>
  );
}

interface Detail {
  label: string;
  value: string;
  state: FieldState;
}

/** What the entry does to the derived measures, if anything. */
function effectText(r: TimelineRow): string | null {
  if (isInconclusive(r.med)) return "Makes the cumulative totals NA from its start on";
  if (!affectsDoseMeasures(r.med)) return null;
  const f = fieldStates(r.med);
  if (f.dose === "missing") return "Without a dose, the prescribed and taken doses are NA";
  if (isIntermittent(r.med))
    return f.frequency === "missing" ? "Without a frequency, the prescribed and taken doses are NA" : null;
  if (f.compliance !== "known") return "Without compliance, the taken dose is NA";
  return null;
}

/** Every field is listed: one that is left out can't be told apart from one that is missing. */
function details(r: TimelineRow, consent: string | null, useLabels: Record<string, string>): Detail[] {
  const m = r.med;
  const f = fieldStates(m);
  const field = (label: string, state: FieldState, value: () => string): Detail => ({
    label,
    state,
    value: state === "known" ? value() : state === "missing" ? "missing" : "not asked (intermittent use)",
  });
  const plain = (label: string, value: string): Detail => ({ label, value, state: "known" });
  const date = (label: string, d: CleanDate): Detail => ({
    label,
    value: dateText(d, consent),
    state: d.date ? "known" : "missing",
  });
  const indication = indicationText(m);

  const out = [
    plain("Class", m.medClass || "—"),
    field("Indication", indication ? "known" : "missing", () => indication ?? ""),
    field(isIntermittent(m) ? "Dose per intake" : "Dose", f.dose, () => doseText(r)),
    field("Use", f.use, () => useLabels[String(m.use)] ?? String(m.use)),
  ];
  // Only asked for intermittent use, where its absence says something.
  if (f.frequency !== "notAsked") out.push(field("Frequency", f.frequency, () => `${m.frequencyPerMonth} / month`));
  const { mg } = effectiveDailyDose(m);
  if (isIntermittent(m) && mg !== null) out.push(plain("Average", `${fmtAverage(mg)} mg / day (used for the dose measures)`));
  out.push(
    field("Compliance", f.compliance, () => complianceText(r)),
    date("Start", r.start),
    date(r.ongoing ? "Ongoing as of" : "End", r.end),
  );
  if (m.durationDays !== null)
    out.push(
      plain(
        "Duration",
        `${m.durationDays} days${m.durationSource && m.durationSource !== "dates" ? ` (from ${m.durationSource})` : ""}`,
      ),
    );
  const effect = effectText(r);
  if (effect) out.push(plain("Effect", effect));
  out.push(plain("Source", `${m.sourceForm} · med ${m.medIdx}`));
  return out;
}

/** Fields the dose measures are computed from. */
const MEASURE_FIELDS = new Set(["Dose", "Dose per intake", "Frequency", "Compliance", "Start", "End", "Ongoing as of"]);

/** All fields of an entry, and what is wrong with its dates. `warn`: warning text, readable on the background it is shown on. */
function EntryDetails({ row: r, info, warn }: { row: TimelineRow; info: Detail[]; warn: string }) {
  const strong = affectsDoseMeasures(r.med);
  return (
    <>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5">
        {info.map((d) => (
          <div key={d.label} className="contents">
            <dt className="opacity-70">{d.label}</dt>
            <dd
              className={cn(
                "wrap-anywhere",
                d.state === "missing" && (strong && MEASURE_FIELDS.has(d.label) ? warn : "italic opacity-80"),
                d.state === "notAsked" && "opacity-60",
              )}
            >
              {d.value}
            </dd>
          </div>
        ))}
      </dl>
      {r.flags.map((f) => (
        <div key={f} className={cn("mt-1", warn)}>
          ⚠ {f}
        </div>
      ))}
    </>
  );
}

const complianceKey = (r: TimelineRow) => `${fieldStates(r.med).compliance} ${complianceText(r)}`;
/** Not judged on the lines of a lane: those depend on the window, and the columns must not change with it. */
const needsWideColumns = ({ rows }: LaneData) => {
  const levels = doseLevels(rows);
  return (
    (levels.length > 1 && rows.some((r) => isIntermittent(r.med))) ||
    levels.some((l) => unique(rows.filter((r) => doseKey(r.med) === l).map(complianceKey)).length > 1)
  );
};

/**
 * Compliance of the entries on one line: "90%", or the range "95% to 99%" when
 * they differ; each bar then shows its own. A missing one shows beside the range.
 */
function ComplianceCell({ rows }: { rows: TimelineRow[] }) {
  const range = complianceRange(rows);
  const missing = rows.find((r) => fieldStates(r.med).compliance === "missing");
  // Not asked, missing, or a single value
  if (!range || (rows.length === 1 && !missing)) {
    const r = missing ?? rows[0];
    return (
      <FieldCell
        label="Compliance"
        value={complianceText(r)}
        state={fieldStates(r.med).compliance}
        strong={affectsDoseMeasures(r.med)}
      />
    );
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
      {range.min === range.max ? `${fmtNum(range.min)}%` : `${fmtNum(range.min)}% to ${fmtNum(range.max)}%`}
      {missing && <MissingChip label="Compliance" strong={affectsDoseMeasures(missing.med)} />}
    </span>
  );
}

/** One value per line of a lane, each level with its bars. */
function LineCells({
  lines,
  isDimmed,
  children,
}: {
  /** The entries on each line. */
  lines: TimelineRow[][];
  isDimmed: (r: TimelineRow) => boolean;
  children: (rows: TimelineRow[]) => React.ReactNode;
}) {
  return (
    <div className="relative text-right text-xs">
      {lines.map((rows, i) => (
        <div
          key={rows[0].key}
          className={cn(
            "absolute inset-x-0 flex h-11 items-center justify-end transition-opacity",
            rows.every(isDimmed) && "opacity-30",
          )}
          style={{ top: `${i * LINE_REM}rem` }}
        >
          <div>{children(rows)}</div>
        </div>
      ))}
    </div>
  );
}

const unique = <T,>(xs: T[]) => [...new Set(xs)];

/** Dates of entries that have no bar, as they lie outside the window. */
const datesText = (r: TimelineRow) => `${r.start.date ?? "?"} – ${r.end.date ?? "?"}`;

/** The same for several entries: from three on, their number and the time they span. */
function allDatesText(rows: TimelineRow[]): string {
  if (rows.length < 3) return rows.map(datesText).join(", ");
  const dates = rows
    .flatMap((r) => [r.start.date, r.end.date])
    .filter((d) => d !== null)
    .sort();
  return `${rows.length} entries, ${dates[0]} – ${dates[dates.length - 1]}`;
}

/** Width kept free for the note on entries outside the window, in % of the track. */
const NOTE_PCT = 9;

/** One drug: its entries as segments on one track, with a line for each dose, the highest on top. */
function Lane({
  lane,
  w,
  trackPx,
  consent,
  useLabels,
  hrefs,
  table,
  isDimmed,
}: {
  lane: LaneData;
  w: Window;
  /** Width of the track in px. */
  trackPx: number;
  consent: string | null;
  useLabels: Record<string, string>;
  hrefs: Record<string, string>;
  /** Table of the antipsychotics that the name links to. */
  table: DoseTable;
  isDimmed: (r: TimelineRow) => boolean;
}) {
  const { rows } = lane;
  const placed = rows.map((row) => ({ row, extent: rowExtent(row, w) }));
  const segments = placed.filter((p) => p.extent.outside === null);
  const levels = doseLevels(rows);
  // Entries without a bar get a note on the line of their dose.
  const notes = levels.flatMap((level) =>
    (["before", "after"] as const)
      .map((side) => ({
        level,
        side,
        rows: placed.filter((p) => p.extent.outside === side && doseKey(p.row.med) === level).map((p) => p.row),
      }))
      .filter((n) => n.rows.length > 0),
  );
  // The notes are laid out like segments, so no bar covers them.
  const boxes = [
    ...segments.map(({ row, extent }) => ({ left: extent.left, right: extent.right, level: doseKey(row.med), rows: [row] })),
    ...notes.map(({ level, side, rows }) => ({
      left: side === "before" ? 0 : 100 - NOTE_PCT,
      right: side === "before" ? NOTE_PCT : 100,
      level,
      rows,
    })),
  ];
  const lines = packLines(boxes, levels);
  /** The entries on each line, in start order. */
  const lineRows = Array.from({ length: Math.max(...lines) + 1 }, (_, line) => {
    const on = new Set(boxes.flatMap((b, i) => (lines[i] === line ? b.rows : [])));
    return rows.filter((row) => on.has(row));
  });
  /** Free width from the start of a segment to whatever comes next on its line. */
  const room = (i: number) =>
    Math.min(100, ...boxes.filter((b, k) => k !== i && lines[k] === lines[i] && b.left > boxes[i].left).map((b) => b.left)) -
    boxes[i].left;

  const allDimmed = rows.every(isDimmed);
  const latest = rows[rows.length - 1];
  const name = laneName(lane);
  /** Its row on the Dose equivalents page, if any. The bars lead to the form. */
  const drug = findDrug(latest.med, table);
  const strong = affectsDoseMeasures(latest.med);
  const flags = unique(rows.flatMap((r) => r.flags));
  const sub = [
    // Without a name, what it was taken for says the most.
    isUnknownMed(latest) ? (shortIndication(latest.med) ?? "Unknown medication") : humanize(latest.med.medClass.toLowerCase()),
    unique(rows.map((r) => medUseLabel(r, useLabels) ?? "use missing")).join(", "),
  ].join(" · ");

  return (
    <div
      data-entries={rows.map((r) => r.key).join(" ")}
      // Of the wrapper in SortableLanes, so that it stays with the pointer on the handle.
      className="grid border-t transition-opacity group-hover/lane:bg-muted/40"
      style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}
    >
      <div className="grid gap-x-2 px-3" style={{ gridTemplateColumns: LABEL_COLS }}>
        {/* Level with the first line */}
        <div className={cn("flex h-11 min-w-0 items-center gap-1.5 transition-opacity", allDimmed && "opacity-30")}>
          <span
            className="size-2 shrink-0 rounded-sm"
            style={FILLS[isUnknownMed(latest) ? "hatched" : "solid"](latest.family.color)}
          />
          <div className="min-w-0 leading-tight">
            <Link
              href={drug ? routes.equivalents(drug.tableId, drug.id) : hrefs[latest.key]}
              prefetch={false}
              className="flex w-fit max-w-full items-center gap-1 rounded-sm text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              title={
                drug
                  ? `${name}\n${equivalentText(drug.hasValue, strong)}`
                  : rows.length > 1
                    ? `${name} (latest of ${rows.length} entries)`
                    : name
              }
            >
              <span className="truncate">{name}</span>
              {drug && (
                <>
                  <EquivalentIcon hasValue={drug.hasValue} strong={strong} />
                  <span className="sr-only">, {drug.hasValue ? "dose equivalent" : "no dose equivalent"}</span>
                </>
              )}
            </Link>
            <div className="truncate text-[11px] text-muted-foreground" title={sub}>
              {sub}
            </div>
          </div>
          {flags.length > 0 && (
            <span title={flags.join("\n")} className="ml-auto shrink-0 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="size-3.5" />
            </span>
          )}
        </div>
        <LineCells lines={lineRows} isDimmed={isDimmed}>
          {(on) => <DoseCell row={on[0]} inline={lineRows.length > 1} />}
        </LineCells>
        <LineCells lines={lineRows} isDimmed={isDimmed}>
          {(on) => <ComplianceCell rows={on} />}
        </LineCells>
      </div>
      <div className="relative mx-2 mt-px" style={{ height: `${LANE_REM + (lineRows.length - 1) * LINE_REM}rem` }}>
        {segments.map(({ row, extent }, i) => (
          <Segment
            key={row.key}
            row={row}
            extent={extent}
            line={lines[i]}
            room={room(i)}
            hit={hitPadding(boxes, lines, i, trackPx)}
            showValues={rows.length > 1}
            consent={consent}
            useLabels={useLabels}
            href={hrefs[row.key]}
            dimmed={isDimmed(row)}
          />
        ))}
        {notes.map((n, k) => (
          <OutsideNote
            key={`${n.level} ${n.side}`}
            side={n.side}
            rows={n.rows}
            line={lines[segments.length + k]}
            short={boxes.some((b, i) => i !== segments.length + k && lines[i] === lines[segments.length + k])}
            hrefs={hrefs}
            dimmed={n.rows.every(isDimmed)}
          />
        ))}
      </div>
    </div>
  );
}

/** Dose and compliance of one entry, as shown with its bar. Compliance is left out where it isn't asked. */
const entryValues = (r: TimelineRow) => [
  doseText(r) ? doseKey(r.med) : "dose missing",
  ...(fieldStates(r.med).compliance === "notAsked" ? [] : [complianceText(r) || "?%"]),
];

/** Stands for the entries of one dose before or after the window. `short`: it shares its line. */
function OutsideNote({
  side,
  rows,
  line,
  short,
  hrefs,
  dimmed,
}: {
  side: "before" | "after";
  rows: TimelineRow[];
  line: number;
  short: boolean;
  hrefs: Record<string, string>;
  dimmed: boolean;
}) {
  const before = side === "before";
  const text = short ? `${rows.length} ${before ? "earlier" : "later"}` : `${allDatesText(rows)} (outside window)`;
  return (
    <Link
      href={hrefs[rows[rows.length - 1].key]}
      prefetch={false}
      title={`Outside the window:\n${rows.map((r) => [datesText(r), ...entryValues(r)].join(", ")).join("\n")}`}
      className={cn(
        "absolute transition-opacity hover:underline",
        HIT_AREA,
        "before:-inset-y-1.5",
        TRACK_LABEL,
        TRACK_LABEL_TEXT,
        before ? "left-0" : "right-0",
        dimmed && "opacity-30",
      )}
      style={{ top: `${0.9375 + line * LINE_REM}rem` }}
    >
      {before ? `← ${text}` : `${text} →`}
    </Link>
  );
}

/** The bar of one entry, with its dose and compliance above it when the lane has several entries. */
function Segment({
  row: r,
  extent: { left, right, clippedLeft, clippedRight },
  line,
  room,
  hit,
  showValues,
  consent,
  useLabels,
  href,
  dimmed,
}: {
  row: TimelineRow;
  extent: Extent;
  line: number;
  /** Width available to the label, in % of the track. */
  room: number;
  /** See hitPadding. */
  hit: { left: number; right: number };
  /** The entry shares its lane, so the columns don't say which values are its own. */
  showValues: boolean;
  consent: string | null;
  useLabels: Record<string, string>;
  href: string;
  dimmed: boolean;
}) {
  const color = r.family.color;
  // The fade is a mask, so it works on solid and hatched bars alike.
  const maskImage = r.startUnknown
    ? "linear-gradient(to right, transparent, black 70%)"
    : r.endUnknown
      ? "linear-gradient(to right, black 30%, transparent)"
      : undefined;
  const fill = FILLS[barFill(r)](color);
  const info = details(r, consent, useLabels);
  const name = rowName(r);
  const labels = [
    clippedLeft && r.start.date && `← since ${r.start.date}`,
    ...(showValues ? entryValues(r).map((v, i) => (i > 0 ? `· ${v}` : v)) : []),
  ].filter((l): l is string => !!l);
  // Not on the container: its opacity would put the labels below the date line.
  const dim = cn("transition-opacity", dimmed && "opacity-30");

  return (
    <div className="pointer-events-none absolute inset-x-0 h-10" style={{ top: `${line * LINE_REM}rem` }}>
      <TrackLabels labels={labels} left={left} width={room} top="0.125rem" className={dim} />
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href={href}
            // Each entry has its own URL, and a form page is large.
            prefetch={false}
            aria-label={`${name}: ${info.map((d) => `${d.label} ${d.value}`).join("; ")}`}
            className={cn(
              "pointer-events-auto absolute top-3.5 flex h-3.5 items-center rounded-[4px] ring-offset-1 hover:ring-2 hover:ring-foreground/40",
              clippedLeft && "rounded-l-none",
              clippedRight && "rounded-r-none",
              r.flags.length > 0 && "outline-2 outline-offset-1 outline-amber-500 outline-dashed",
              dim,
            )}
            // 1px short, so a gap separates it from an entry that starts where it ends.
            style={{ left: `${left}%`, width: `max(2px, ${right - left}% - 1px)` }}
          >
            <HitArea {...hit} />
            {/* The fill is a child: a mask on the link would also clip its ring and outline. */}
            <span
              // No border where the window cuts the bar off: it doesn't end there. As classes: React can't undo a
              // single side of the inline border when the window changes.
              className={cn("size-full rounded-[inherit]", clippedLeft && "border-l-0!", clippedRight && "border-r-0!")}
              style={{ ...fill, maskImage }}
            />
          </Link>
        </TooltipTrigger>
        <TooltipContent className="max-w-sm text-xs">
          {/* single block child: TooltipContent is inline-flex */}
          <div className="min-w-0">
            <div className="mb-1 font-medium">{name}</div>
            <EntryDetails row={r} info={info} warn={TOOLTIP_WARN} />
            <div className="mt-1 opacity-70">Click to go to this entry in the source form</div>
          </div>
        </TooltipContent>
      </Tooltip>
      {r.ongoing && r.end.date && !clippedRight && (
        <ChevronRight
          className={cn("absolute top-[11px] size-5", dim)}
          style={{ left: `calc(${right}% - 6px)`, color }}
          aria-hidden
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ tables */

/** Everything the timeline says about an entry, for what the columns of a table have no room for. */
function EntryInfo({
  row: r,
  meds,
  consent,
  useLabels,
}: {
  row: TimelineRow;
  /** The medications a "no meds" answer can contradict. */
  meds: TimelineRow[];
  consent: string | null;
  useLabels: Record<string, string>;
}) {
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

const MED_COLUMNS: { key: MedSortKey; label: string }[] = [
  { key: "name", label: "Medication" },
  { key: "class", label: "Class" },
  { key: "indication", label: "Indication" },
  { key: "dose", label: "Dose / use" },
  { key: "compliance", label: "Compliance" },
  { key: "start", label: "Start" },
  { key: "end", label: "End" },
  { key: "duration", label: "Duration" },
  { key: "status", label: "Status" },
];

function SortHeader({
  column,
  sort,
  onToggle,
  last,
  className,
}: {
  column: { key: MedSortKey; label: string };
  sort: { key: MedSortKey; dir: SortDir } | null;
  onToggle: (key: MedSortKey) => void;
  last: boolean;
  className?: string;
}) {
  const active = sort?.key === column.key ? sort.dir : null;
  const Icon = active === "asc" ? ArrowUp : active === "desc" ? ArrowDown : ArrowUpDown;
  const next = active === null ? "ascending" : active === "asc" ? "descending" : "default order";
  return (
    <th
      // The last one has room for the hit area of its button, which would make the table scroll.
      className={cn("py-1.5 font-medium", last ? "pr-1" : "pr-3", className)}
      aria-sort={active === "asc" ? "ascending" : active === "desc" ? "descending" : "none"}
    >
      <button
        type="button"
        onClick={() => onToggle(column.key)}
        aria-label={`Sort by ${column.label}, ${next}`}
        className={cn("relative inline-flex items-center gap-1 hover:text-foreground", HIT_AREA, active && "text-foreground")}
      >
        {column.label}
        <Icon className={cn("size-3", !active && "opacity-40")} />
      </button>
    </th>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border">
      <div className="border-b bg-muted/50 px-3 py-2 text-sm font-medium">
        {title} {note && <span className="font-normal text-muted-foreground">: {note}</span>}
      </div>
      <div className="p-3">{children}</div>
    </section>
  );
}

/** As dateText, but a date only wraps before its study day, not at its hyphens. */
function DateCell({ date: d, consent }: { date: CleanDate; consent: string | null }) {
  if (!d.date) return dateText(d, consent);
  return (
    <>
      <span className="whitespace-nowrap">{d.date}</span>
      {consent && (
        <>
          {" "}
          <span className="whitespace-nowrap">({formatStudyDay(studyDay(d.date, consent))})</span>
        </>
      )}
    </>
  );
}

function MedTable({
  rows,
  meds,
  consent,
  useLabels,
  hrefs,
  isDimmed,
}: {
  rows: TimelineRow[];
  /** All medications of the subject, shown here or not. */
  meds: TimelineRow[];
  consent: string | null;
  useLabels: Record<string, string>;
  hrefs: Record<string, string>;
  isDimmed: (r: TimelineRow) => boolean;
}) {
  // null = default (timeline) order. Each table instance sorts independently.
  const [sort, setSort] = useState<{ key: MedSortKey; dir: SortDir } | null>(null);
  const sorted = useMemo(() => (sort ? sortMedRows(rows, sort.key, sort.dir) : rows), [rows, sort]);
  // Click cycles: ascending → descending → default order.
  const toggle = (key: MedSortKey) =>
    setSort((cur) => (cur?.key !== key ? { key, dir: "asc" } : cur.dir === "asc" ? { key, dir: "desc" } : null));

  return (
    // In a narrow window, long values are cut off so that the table fits: the info card has them in full.
    <div className="@container overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-left text-muted-foreground">
          <tr className="border-b">
            {MED_COLUMNS.map((c, i) => (
              <Fragment key={c.key}>
                <SortHeader
                  column={c}
                  sort={sort}
                  onToggle={toggle}
                  last={i === MED_COLUMNS.length - 1}
                  // No wider than its names: the info icon stays next to them.
                  className={c.key === "name" ? "w-px" : undefined}
                />
                {c.key === "name" && (
                  <th className="w-px py-1.5 pr-3">
                    <span className="sr-only">Details</span>
                  </th>
                )}
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {sorted.map((r) => (
            <tr
              key={r.key}
              data-entries={r.key}
              className={cn(
                "scroll-my-16 transition-opacity",
                r.flags.length > 0 && "bg-amber-500/5",
                isDimmed(r) && "opacity-30",
              )}
            >
              <td className="py-1 pr-3">
                {/* td ignores max-width in auto table layout: truncate an inner block */}
                <Link
                  href={hrefs[r.key]}
                  prefetch={false}
                  className="block max-w-36 truncate hover:underline @min-[80rem]:max-w-72"
                  title={rowName(r)}
                >
                  {rowName(r)}
                </Link>
              </td>
              <td className="py-1 pr-3">
                <EntryInfo row={r} meds={meds} consent={consent} useLabels={useLabels} />
              </td>
              <td className="py-1 pr-3">
                <span
                  className={cn("mr-1.5 inline-block size-2 rounded-sm", isNoMeds(r) && "border border-foreground/60")}
                  style={isNoMeds(r) ? undefined : { background: r.family.color }}
                />
                {r.med.medClass}
              </td>
              <td className="py-1 pr-3">
                {isNoMeds(r) ? (
                  "—"
                ) : indicationText(r.med) ? (
                  <span className="block max-w-32 truncate @min-[80rem]:max-w-48" title={indicationText(r.med) ?? undefined}>
                    {indicationText(r.med)}
                  </span>
                ) : (
                  <MissingChip label="Indication" strong={false} />
                )}
              </td>
              <td className="py-1 pr-3">
                {isNoMeds(r) ? (
                  "—"
                ) : (
                  <>
                    <DoseCell row={r} inline />
                    {` · ${medUseLabel(r, useLabels) ?? "use missing"}`}
                  </>
                )}
              </td>
              <td className="py-1 pr-3">
                {isNoMeds(r) ? (
                  "—"
                ) : (
                  <FieldCell
                    label="Compliance"
                    value={complianceText(r)}
                    state={fieldStates(r.med).compliance}
                    strong={affectsDoseMeasures(r.med)}
                  />
                )}
              </td>
              <td className="py-1 pr-3 tabular-nums">
                {r.fromStart ? "from the start" : <DateCell date={r.start} consent={consent} />}
              </td>
              <td className="py-1 pr-3 tabular-nums">
                <DateCell date={r.end} consent={consent} />
              </td>
              <td className="py-1 pr-3">
                {r.med.durationDays !== null ? `${r.med.durationDays} d` : "—"}
                {r.med.durationSource && r.med.durationSource !== "dates" && (
                  <span className="hidden text-muted-foreground @min-[80rem]:inline"> ({r.med.durationSource})</span>
                )}
              </td>
              <td className="py-1">
                {medStatus(r)}
                {r.flags.length > 0 && <span className="ml-1 text-amber-700 dark:text-amber-400"> ⚠ {r.flags.join("; ")}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
