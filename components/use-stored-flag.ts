import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
/** Used while storage is blocked: the choice then holds until the page is reloaded. */
const unsaved = new Map<string, boolean>();

function read(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return unsaved.get(key) ?? false;
  }
}

function save(key: string, on: boolean) {
  try {
    if (on) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {
    unsaved.set(key, on);
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // changed in another tab
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** A choice remembered in this browser. Off until it is made. */
export function useStoredFlag(key: string): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => false,
  );
  return [on, (next) => save(key, next)];
}
