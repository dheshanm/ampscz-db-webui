import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let first = false;

function set(next: boolean) {
  first = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Whether the summary compares with the first visit instead of the previous one. It holds while moving between visits,
 * forms and subjects, but not after a reload: everyone starts with the previous visit.
 */
export function useCompareFirst(): [boolean, (first: boolean) => void] {
  return [
    useSyncExternalStore(
      subscribe,
      () => first,
      () => false,
    ),
    set,
  ];
}
