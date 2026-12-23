"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

type Changes = Record<string, string | null>;

/** Explore keeps its state in the URL, so that every view can be linked to. */
export function useExploreParams() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();

  const url = (changes: Changes) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    return `${pathname}?${next.toString()}`;
  };
  const go = (changes: Changes) => startTransition(() => router.replace(url(changes), { scroll: false }));

  const bar = sp.get("bar");
  const group = sp.get("group");
  return {
    sp,
    pending,
    /** Change the chart. The bar picked before may not exist in the new one. */
    update: (changes: Changes) => go({ bar: null, group: null, ...changes }),
    /** The bar whose records are listed. */
    bar,
    group,
    /** List the records of a bar, or of one group in it. Picking it again closes the list. */
    pick: (key: string, inGroup?: string) =>
      go(bar === key && group === (inGroup ?? null) ? { bar: null, group: null } : { bar: key, group: inGroup ?? null }),
    /** Group that stands out in the chart. The server doesn't need it, so no request is made. */
    focus: sp.get("focus"),
    setFocus: (key: string | null) => window.history.replaceState(null, "", url({ focus: key })),
  };
}
