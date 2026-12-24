"use client";

import { type PointerEvent, useRef } from "react";
import { Button } from "@/components/ui/button";
import { type Lane, rowExtent } from "@/lib/medication-lanes";
import {
  addDays,
  clampDate,
  dateAtPct,
  daysBetween,
  formatDays,
  formatStudyDay,
  MIN_VIEW_DAYS,
  moveRange,
  positionPct,
  resizeRange,
  spanDays,
  studyDay,
  type TimelineRow,
  timeTicks,
  type Window,
} from "@/lib/medications";
import { cn } from "@/lib/utils";
import { DateInput } from "./date-input";
import { dateSliderProps, onDateKey } from "./date-slider";
import { useTrackWidth } from "./use-track-width";

type Edge = "start" | "end";

/** Fewer lanes than this don't fill the height: their bars would be too thick. */
const MIN_LANES = 7;

/**
 * Chooses the part of the history that is drawn below, on an overview of all of
 * it. It never changes a measure: those have their own range, marked here at the
 * bottom of the bars.
 */
export function ViewRange({
  view,
  bounds,
  lanes,
  isDimmed,
  consent,
  date,
  countedFrom,
  onView,
}: {
  view: Window;
  /** The whole history. */
  bounds: Window;
  lanes: Lane[];
  isDimmed: (r: TimelineRow) => boolean;
  consent: string | null;
  /** End of the selected range, and the first day that counts in it. */
  date: string;
  countedFrom: string | null;
  /** null = all of it. */
  onView: (view: Window | null) => void;
}) {
  /** What is being dragged, and where it was when grabbed. */
  const drag = useRef<{ what: Edge | "range"; x: number; view: Window } | null>(null);

  const [trackRef, trackPx] = useTrackWidth();

  const all = view.start === bounds.start && view.end === bounds.end;
  const x = (d: string) => positionPct(d, bounds);
  const [left, right] = [x(view.start), x(view.end)];
  const change = (next: Window) => {
    if (next.start === view.start && next.end === view.end) return;
    onView(next.start === bounds.start && next.end === bounds.end ? null : next);
  };
  const resize = (edge: Edge, d: string) => change(resizeRange(view, edge, d, bounds));

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = e.currentTarget.getBoundingClientRect();
    const pct = ((e.clientX - box.left) / box.width) * 100;
    const grip = (e.target as HTMLElement).closest<HTMLElement>("[data-edge]")?.dataset.edge as Edge | undefined;
    if (!grip && pct >= left && pct <= right) {
      drag.current = { what: "range", x: e.clientX, view };
      return;
    }
    const edge = grip ?? (pct < left ? "start" : "end");
    let grabbed = view;
    if (!grip) {
      grabbed = resizeRange(view, edge, dateAtPct(pct, bounds), bounds);
      change(grabbed);
    }
    drag.current = { what: edge, x: e.clientX, view: grabbed };
    e.currentTarget.querySelector<HTMLElement>(`[data-edge=${edge}]`)?.focus({ preventScroll: true });
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const { width } = e.currentTarget.getBoundingClientRect();
    const days = Math.round(((e.clientX - d.x) / width) * daysBetween(bounds.start, bounds.end));
    change(
      d.what === "range" ? moveRange(d.view, days, bounds) : resizeRange(d.view, d.what, addDays(d.view[d.what], days), bounds),
    );
  };

  const grip = (edge: Edge) => {
    const reach =
      edge === "start"
        ? { start: bounds.start, end: addDays(view.end, -MIN_VIEW_DAYS) }
        : { start: addDays(view.start, MIN_VIEW_DAYS), end: bounds.end };
    return (
      <div
        data-edge={edge}
        {...dateSliderProps(view[edge], bounds, consent)}
        aria-label={edge === "start" ? "Start of the view" : "End of the view"}
        title={view[edge]}
        onKeyDown={(e) => onDateKey(e, view[edge], reach, (d) => resize(edge, d))}
        // Outside the range, so that both can be grabbed however short it is.
        className={cn(
          "absolute inset-y-0 z-[1] flex w-2 cursor-ew-resize items-center justify-center border border-foreground/60 bg-background outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
          edge === "start" ? "-translate-x-full rounded-l-sm" : "rounded-r-sm",
          // Easier to grab than it is wide, on both sides if that leaves enough of the range to drag.
          "before:absolute before:inset-y-0",
          edge === "start" ? "before:-left-2" : "before:-right-2",
          ((right - left) / 100) * trackPx > 48 ? "before:-inset-x-2" : edge === "start" ? "before:right-0" : "before:left-0",
        )}
        style={{ left: `${edge === "start" ? left : right}%` }}
      >
        <span className="h-3 w-px bg-foreground/60" />
      </div>
    );
  };

  const selected = [x(countedFrom ?? bounds.start), x(clampDate(date, bounds))];
  const height = Math.max(MIN_LANES, lanes.length);
  return (
    <div className="grid border-b" style={{ gridTemplateColumns: "var(--label-w) minmax(0,1fr)" }}>
      <div className="px-3 py-1.5 text-[11px]">
        <div className="flex h-5 items-center gap-2">
          <span className="font-medium whitespace-nowrap text-muted-foreground">View (drag)</span>
          <span className="whitespace-nowrap tabular-nums" title="Days shown below, first and last included">
            {formatDays(spanDays(view))}
          </span>
          {consent && (
            <span className="truncate text-muted-foreground tabular-nums">
              {formatStudyDay(studyDay(view.start, consent))} to {formatStudyDay(studyDay(view.end, consent))}
            </span>
          )}
          <Button size="xs" variant="outline" className="ml-auto" disabled={all} onClick={() => onView(null)}>
            Show all
          </Button>
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          <DateInput
            label="Start of the view"
            date={view.start}
            w={{ start: bounds.start, end: addDays(view.end, -MIN_VIEW_DAYS) }}
            onDate={(d) => resize("start", d)}
          />
          <span className="text-muted-foreground">to</span>
          <DateInput
            label="End of the view"
            date={view.end}
            w={{ start: addDays(view.start, MIN_VIEW_DAYS), end: bounds.end }}
            onDate={(d) => resize("end", d)}
          />
        </div>
      </div>
      <div className="relative mx-2 my-1.5">
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          className="relative h-10 cursor-ew-resize touch-none select-none"
        >
          <svg
            viewBox={`0 0 100 ${height}`}
            preserveAspectRatio="none"
            className="absolute inset-x-0 top-1 h-7 w-full"
            aria-hidden
          >
            {lanes.flatMap((l, i) =>
              l.rows.map((r) => {
                const { left: a, right: b } = rowExtent(r, bounds);
                return (
                  <rect
                    key={r.key}
                    x={a}
                    y={i + 0.15}
                    width={b - a}
                    height={0.7}
                    fill={r.family.color}
                    opacity={isDimmed(r) ? 0.2 : 0.9}
                  />
                );
              }),
            )}
          </svg>
          {consent && (
            <div className="absolute inset-y-0 border-l-2 border-foreground/60" style={{ left: `${x(consent)}%` }} aria-hidden />
          )}
          {/* What is not shown below */}
          <div className="absolute inset-y-0 left-0 bg-background/75" style={{ width: `${left}%` }} />
          <div className="absolute inset-y-0 right-0 bg-background/75" style={{ width: `${100 - right}%` }} />
          <div
            className={cn("absolute inset-y-0 border-y border-foreground/60", !all && "cursor-grab active:cursor-grabbing")}
            style={{ left: `${left}%`, width: `${right - left}%` }}
          />
          <div
            className="pointer-events-none absolute bottom-0.5 h-0.5 border-r-2 border-(--viz-8) bg-(--viz-8)"
            style={{ left: `${selected[0]}%`, width: `max(2px, ${selected[1] - selected[0]}%)` }}
            aria-hidden
          />
          {grip("start")}
          {grip("end")}
        </div>
        <div ref={trackRef} className="relative h-4 text-[10px] leading-4 text-muted-foreground" aria-hidden>
          {timeTicks(bounds, trackPx).map((t) => (
            <span key={t.date} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${x(t.date)}%` }}>
              {t.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
