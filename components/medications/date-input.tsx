"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import type { Window } from "@/lib/medications";

/** Commits as soon as a date inside the window is entered; anything else is dropped on blur. */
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
  return (
    <Input
      type="date"
      aria-label={label}
      className="h-7 w-36 bg-background tabular-nums"
      value={draft ?? date ?? ""}
      min={w.start}
      max={w.end}
      onChange={(e) => {
        const v = e.target.value;
        setDraft(v);
        if (v >= w.start && v <= w.end) onDate(v);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
