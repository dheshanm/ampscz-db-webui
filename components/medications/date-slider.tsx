"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import {
  addDays,
  clampDate,
  dateAtPct,
  daysBetween,
  formatStudyDay,
  outsideWindow,
  positionPct,
  studyDay,
  type Window,
} from "@/lib/medications";
import { cn } from "@/lib/utils";

/**
 * Pointer handlers for an element spanning the date axis: press or drag to pick
 * a date. Radix's slider isn't used because it shifts its thumb near the ends,
 * so it would not line up with the bars.
 */
export function useDateScrub(w: Window, onChange: (date: string) => void) {
  const pick = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onChange(dateAtPct(((e.clientX - box.left) / box.width) * 100, w));
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pick(e);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);
    },
  };
}

/** Moves a date handle with the keyboard, within `w`. */
export function onDateKey(e: KeyboardEvent, date: string, w: Window, onChange: (date: string) => void) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const step = e.shiftKey ? 7 : 1;
  const next: Record<string, string> = {
    ArrowRight: addDays(date, step),
    ArrowUp: addDays(date, step),
    ArrowLeft: addDays(date, -step),
    ArrowDown: addDays(date, -step),
    PageUp: addDays(date, 30),
    PageDown: addDays(date, -30),
    Home: w.start,
    End: w.end,
  };
  if (!next[e.key]) return;
  e.preventDefault();
  onChange(clampDate(next[e.key], w));
}

/** ARIA value of a date handle: days from the start of the window. */
export function dateSliderProps(date: string, w: Window, consent: string | null) {
  return {
    role: "slider",
    tabIndex: 0,
    "aria-valuemin": 0,
    "aria-valuemax": daysBetween(w.start, w.end),
    "aria-valuenow": daysBetween(w.start, clampDate(date, w)),
    "aria-valuetext": consent ? `${date}, ${formatStudyDay(studyDay(date, consent))}` : date,
  };
}

/**
 * The selected range: its end is the date of the measures, its start the first
 * day of the cumulative ones. The dates are shown on the axis above. Must fill
 * the same box as the bar tracks. A handle of a date outside the window is an
 * arrow at that edge.
 */
export function DateSlider({
  date,
  from,
  countedFrom,
  w,
  consent,
  onChange,
  onFrom,
}: {
  date: string;
  /** null = from the first record on. */
  from: string | null;
  /** First day that counts: `from`, or the start of the first record. null = not known. */
  countedFrom: string | null;
  w: Window;
  consent: string | null;
  onChange: (date: string) => void;
  onFrom: (date: string) => void;
}) {
  const thumb = useRef<HTMLDivElement>(null);
  const scrub = useDateScrub(w, onChange);
  const pct = positionPct(clampDate(date, w), w);
  const fromPct = countedFrom ? positionPct(clampDate(countedFrom, w), w) : 0;
  const side = outsideWindow(date, w);

  return (
    <div
      {...scrub}
      onPointerDown={(e) => {
        scrub.onPointerDown(e);
        // Keep the arrow keys working after a click; preventDefault stops text selection.
        e.preventDefault();
        thumb.current?.focus({ preventScroll: true });
      }}
      className="absolute inset-0 cursor-ew-resize touch-none select-none"
    >
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-muted-foreground/20" />
      <div
        className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-(--viz-8)/50"
        style={{ left: `${fromPct}%`, width: `${pct - fromPct}%` }}
      />
      <StartHandle date={date} from={from} countedFrom={countedFrom} w={w} consent={consent} pct={fromPct} onFrom={onFrom} />
      <div
        ref={thumb}
        {...dateSliderProps(date, w, consent)}
        onKeyDown={(e) => onDateKey(e, date, w, onChange)}
        aria-label="End of the selected range: date for the derived measures"
        // Round and exactly on the date: anything wider would read as a range on this axis.
        className={cn(
          "absolute top-1/2 z-[1] flex size-3.5 -translate-1/2 items-center justify-center rounded-full border-(--viz-8) bg-background shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          side ? "border" : "border-3",
        )}
        style={{ left: `${pct}%` }}
      >
        {side && <EdgeArrow side={side} />}
      </div>
    </div>
  );
}

function EdgeArrow({ side, className }: { side: "before" | "after"; className?: string }) {
  const Icon = side === "before" ? ChevronLeft : ChevronRight;
  return <Icon className={cn("size-3 shrink-0 text-(--viz-8)", className)} strokeWidth={3} aria-hidden />;
}

/** An opening bracket on the first day that counts. Gray while no start is set: then it is that of the first record. */
function StartHandle({
  date,
  from,
  countedFrom,
  w,
  consent,
  pct,
  onFrom,
}: {
  date: string;
  from: string | null;
  countedFrom: string | null;
  w: Window;
  consent: string | null;
  pct: number;
  onFrom: (date: string) => void;
}) {
  /** Distance from the pointer to the handle, so that it doesn't jump when grabbed. */
  const grab = useRef(0);
  const track = (el: HTMLElement) => el.parentElement!.getBoundingClientRect();
  const side = countedFrom ? outsideWindow(countedFrom, w) : null;
  const current = countedFrom ?? w.start;
  const firstRecord = countedFrom
    ? `the first record (${countedFrom}${side === "before" ? ", before this view" : ""})`
    : "the first record";
  // The start can't be after the end, which may itself be out of view.
  const reach = { start: w.start, end: clampDate(date, w) };
  return (
    <div
      {...dateSliderProps(current, w, consent)}
      aria-label="Start of the selected range: first day of the cumulative measures"
      {...(!from && { "aria-valuetext": `first record${countedFrom ? `, ${countedFrom}` : ""}` })}
      title={`Cumulative measures count from ${from ?? `${firstRecord}.\nDrag to count from a later date`}`}
      onKeyDown={(e) => onDateKey(e, current, reach, onFrom)}
      onPointerDown={(e) => {
        // The track would move the end of the range.
        e.stopPropagation();
        if (e.button !== 0) return;
        e.preventDefault();
        const box = track(e.currentTarget);
        grab.current = e.clientX - (box.left + (pct / 100) * box.width);
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus({ preventScroll: true });
      }}
      onPointerMove={(e) => {
        e.stopPropagation();
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const box = track(e.currentTarget);
        const next = dateAtPct(((e.clientX - grab.current - box.left) / box.width) * 100, w);
        onFrom(clampDate(next, reach));
      }}
      className={cn(
        "absolute top-1/2 flex h-4 w-2 -translate-y-1/2 items-center rounded-l-xs border-2 border-r-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        // Easier to grab than it is wide
        "before:absolute before:-inset-x-2 before:-inset-y-1.5",
        from ? "border-(--viz-8)" : "border-muted-foreground/60",
      )}
      style={{ left: `calc(${pct}% - 1px)` }}
    >
      {/* Beside the bracket, or the handle of the end would cover it when that is close to the edge. */}
      {side && (
        <EdgeArrow side={side} className={cn(side === "before" && "absolute right-full", !from && "text-muted-foreground")} />
      )}
    </div>
  );
}
