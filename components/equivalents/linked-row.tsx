"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { scrollToId, visitKey } from "@/lib/scroll-to";
import { rowId } from "./row-id";

/**
 * Runs `onArrive` once per visit to a link with `?row=`. Next hides a page instead of unmounting it,
 * and shows it again (running this effect) for a new link to it as well as for "back", which should
 * return to where the reader was. `onArrive` returns false if it has to be tried again.
 *
 * `row` must come from the server, like the rows: the URL can change before they are there.
 */
export function useArrival(tableId: string, row: string | undefined, onArrive: (row: string) => boolean) {
  const arrivedFor = useRef<string | null>(null);
  const arrive = useEffectEvent(onArrive);
  useEffect(() => {
    if (!row) return;
    const visit = `${visitKey()} ${tableId} ${row}`;
    if (arrivedFor.current !== visit && arrive(row)) arrivedFor.current = visit;
  }, [tableId, row]);
}

/** Scrolls to the drug that the URL points to. Rendered after the tables. */
export function JumpToRow({ tableId, row }: { tableId: string; row: string }) {
  useArrival(tableId, row, (id) => scrollToId(rowId(id)));
  return null;
}
