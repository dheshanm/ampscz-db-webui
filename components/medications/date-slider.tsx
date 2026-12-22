"use client";

import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import { addDays, clampDate, dateAtPct, formatStudyDay, positionPct, studyDay, type Window } from "@/lib/medications";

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

/** Slider track and thumb. Must fill the same box as the bar tracks. */
export function DateSlider({
  date,
  w,
  consent,
  onChange,
}: {
  date: string;
  w: Window;
  consent: string | null;
  onChange: (date: string) => void;
}) {
  const thumb = useRef<HTMLDivElement>(null);
  const scrub = useDateScrub(w, onChange);
  const pct = positionPct(date, w);
  const day = consent ? formatStudyDay(studyDay(date, consent)) : null;

  const onKeyDown = (e: KeyboardEvent) => {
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
  };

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
        ref={thumb}
        role="slider"
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label="Date for the derived measures"
        aria-valuemin={0}
        aria-valuemax={Math.round((Date.parse(w.end) - Date.parse(w.start)) / 86_400_000)}
        aria-valuenow={Math.round((Date.parse(date) - Date.parse(w.start)) / 86_400_000)}
        aria-valuetext={day ? `${date}, ${day}` : date}
        className="absolute top-1/2 w-38 -translate-1/2 rounded-full border-2 border-(--viz-8) bg-background px-2 py-px text-center font-medium whitespace-nowrap text-foreground tabular-nums shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        // Centered on the date line, except within half its width (w-38) of the ends.
        style={{ left: `clamp(4.75rem, ${pct}%, 100% - 4.75rem)` }}
      >
        {date}
        {day && <span className="ml-1.5 font-normal text-muted-foreground">{day}</span>}
      </div>
    </div>
  );
}
