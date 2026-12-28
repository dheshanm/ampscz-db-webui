import { useMemo, useSyncExternalStore } from "react";
import { type ColumnChoice, parseColumnChoice } from "@/lib/medication-table";

const STORAGE_KEY = "medication-table-columns";
const listeners = new Set<() => void>();
/** Used while storage is blocked: the choice then holds until the page is reloaded. */
let unsaved: string | null = null;

function read(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? unsaved;
  } catch {
    return unsaved;
  }
}

function save(choice: ColumnChoice) {
  const value = Object.keys(choice).length > 0 ? JSON.stringify(choice) : null;
  unsaved = null;
  try {
    if (value) localStorage.setItem(STORAGE_KEY, value);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    unsaved = value;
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

/** Columns the user has shown or hidden, remembered in this browser and shared by all medication tables. */
export function useColumnChoice(): [ColumnChoice, (choice: ColumnChoice) => void] {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return [useMemo(() => parseColumnChoice(raw), [raw]), save];
}
