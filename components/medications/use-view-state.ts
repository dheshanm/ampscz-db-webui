import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { type MedicationViewState, parseViewState, withViewState } from "@/lib/medication-view-state";

/** Dragging changes the state many times a second, and browsers limit how often the URL can change. */
const WRITE_DELAY_MS = 300;

/**
 * The state of the tab, kept in the URL so that it can be linked to and *Back*
 * restores it. The server doesn't need it, so no request is made, and a change
 * is no history entry of its own.
 */
export function useViewState(): [MedicationViewState, (changes: Partial<MedicationViewState>) => void] {
  const query = useSearchParams().toString();
  const saved = useMemo(() => parseViewState(query), [query]);
  /** Changes on their way to the URL. `sentFrom`: the query they replaced, once written. */
  const [draft, setDraft] = useState<{ state: MedicationViewState; sentFrom: string | null } | null>(null);

  // The router reports a new URL a little later. Until then `saved` is the old state.
  if (draft && draft.sentFrom !== null && draft.sentFrom !== query) setDraft(null);

  useEffect(() => {
    if (!draft || draft.sentFrom !== null) return;
    const timer = setTimeout(() => {
      const next = withViewState(query, draft.state);
      if (next === query) return setDraft(null);
      window.history.replaceState(null, "", window.location.pathname + (next && `?${next}`));
      setDraft({ ...draft, sentFrom: query });
    }, WRITE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, query]);

  // Next.js keeps pages that were left. Without this, a change that didn't make it
  // into the URL would turn up in a later visit.
  useLayoutEffect(() => () => setDraft(null), []);

  const update = (changes: Partial<MedicationViewState>) =>
    setDraft((d) => ({ state: { ...(d?.state ?? saved), ...changes }, sentFrom: null }));
  return [draft?.state ?? saved, update];
}
