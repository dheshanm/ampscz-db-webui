"use client";

import { createContext, type ReactNode, use } from "react";
import { matchParts } from "@/lib/match-text";
import { cn } from "@/lib/utils";

/** Behind what a search found. Not amber: that stands for missing and contradictory data. */
export const FOUND = "bg-yellow-200 dark:bg-yellow-400/35";

const Words = createContext<string[]>([]);

/** Marks these words in every `MarkText` inside, tooltips included. */
export function MarkWords({ words, children }: { words: string[]; children: ReactNode }) {
  return <Words value={words}>{children}</Words>;
}

/** Text with the words of the search marked. Plain text outside of a `MarkWords`. */
export function MarkText({ children: text }: { children: string }) {
  const words = use(Words);
  if (words.length === 0) return text;
  return matchParts(text, words).map((p, i) =>
    p.match ? (
      <mark key={i} className={cn("rounded-[2px] text-inherit", FOUND)}>
        {p.text}
      </mark>
    ) : (
      p.text
    ),
  );
}
