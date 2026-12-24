"use client";

import { useSearchParams } from "next/navigation";

type Changes = Record<string, string | null>;

/**
 * Filters and sorting are kept in the URL, so that a reviewer can send "the rows I mean" as a link.
 * The browser has every row of the table, so changing them makes no request.
 */
export function useTableParams() {
  const sp = useSearchParams();
  const set = (changes: Changes) => {
    // From the address bar, not `sp`, which lags behind when two changes follow each other.
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const query = next.toString();
    window.history.replaceState(null, "", window.location.pathname + (query && `?${query}`));
  };
  return { sp, set };
}
