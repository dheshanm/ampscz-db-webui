import { useSearchParams } from "next/navigation";

/**
 * What is open or chosen in a subject's tab, kept in the URL so that it can be linked to. The server doesn't need it,
 * so changing it loads nothing. Inside `<Suspense>` only, like everything that reads the URL.
 */
export function useUrlState() {
  const sp = useSearchParams();
  /** null or "" takes it out of the URL. */
  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(sp.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    window.history.replaceState(null, "", window.location.pathname + (next.size > 0 ? `?${next}` : ""));
  };
  const setOf = (key: string): ReadonlySet<string> => new Set((sp.get(key) ?? "").split(",").filter(Boolean));
  return {
    get: (key: string) => sp.get(key),
    set,
    /** A list of keys, such as the open rows. */
    setOf,
    toggleIn: (key: string, item: string) => {
      const next = new Set(setOf(key));
      if (!next.delete(item)) next.add(item);
      set(key, [...next].join(","));
    },
  };
}
