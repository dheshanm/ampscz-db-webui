import { useSearchParams } from "next/navigation";

/**
 * What is open or chosen in a subject's tab, kept in the URL so that it can be linked to. The server doesn't need it,
 * so changing it loads nothing. Inside `<Suspense>` only, like everything that reads the URL.
 */
export function useUrlState() {
  const sp = useSearchParams();
  // Changes start from the address itself: after two quick clicks, `sp` is still the one from before the first.
  const current = () => new URLSearchParams(window.location.search);
  /** null or "" takes it out of the URL. */
  const set = (key: string, value: string | null) => {
    const next = current();
    if (value) next.set(key, value);
    else next.delete(key);
    window.history.replaceState(null, "", window.location.pathname + (next.size > 0 ? `?${next}` : ""));
  };
  const listOf = (params: Pick<URLSearchParams, "get">, key: string) => (params.get(key) ?? "").split(",").filter(Boolean);
  return {
    get: (key: string) => sp.get(key),
    set,
    /** A list of keys, such as the open rows. */
    setOf: (key: string): ReadonlySet<string> => new Set(listOf(sp, key)),
    toggleIn: (key: string, item: string) => {
      const next = new Set(listOf(current(), key));
      if (!next.delete(item)) next.add(item);
      set(key, [...next].join(","));
    },
  };
}
