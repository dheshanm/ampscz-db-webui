"use client";

import { CalendarDays } from "lucide-react";
import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { parseDate, type Window } from "@/lib/medications";

/**
 * A date as YYYY-MM-DD, typed or picked. Not a date input of its own: browsers show those in the
 * format of the user's locale. One lies behind it, for the browser's calendar.
 *
 * Commits as soon as a date inside the window is entered; anything else is dropped on blur.
 */
export function DateInput({
  date,
  w,
  onDate,
  label,
}: {
  /** null = empty. */
  date: string | null;
  /** Dates that can be entered. */
  w: Window;
  onDate: (date: string) => void;
  label: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const usable = (text: string) => {
    const d = parseDate(text);
    return d !== null && d >= w.start && d <= w.end ? d : null;
  };
  const enter = (text: string) => {
    const d = usable(text);
    if (d) onDate(d);
  };
  // Not while it is still being typed
  const invalid = draft !== null && draft.trim().length >= 10 && !usable(draft);

  return (
    <span className="relative inline-flex">
      <input
        ref={picker}
        type="date"
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute inset-0 size-full opacity-0"
        value={date ?? ""}
        min={w.start}
        max={w.end}
        onChange={(e) => enter(e.target.value)}
      />
      <Input
        aria-label={label}
        aria-invalid={invalid || undefined}
        title={`YYYY-MM-DD, from ${w.start} to ${w.end}`}
        placeholder="YYYY-MM-DD"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        maxLength={10}
        className="h-7 w-32 bg-background pr-7 font-normal tabular-nums"
        value={draft ?? date ?? ""}
        onChange={(e) => {
          setDraft(e.target.value);
          enter(e.target.value);
        }}
        onBlur={() => setDraft(null)}
      />
      <button
        type="button"
        aria-label={`${label}: open the calendar`}
        className="absolute inset-y-0 right-0 flex w-7 items-center justify-center rounded-r-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        onClick={() => picker.current?.showPicker()}
      >
        <CalendarDays className="size-3.5" aria-hidden />
      </button>
    </span>
  );
}
