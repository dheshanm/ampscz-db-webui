"use client";

import { useSyncExternalStore } from "react";
import type { DrugKey, EntryKey } from "@/lib/annotations/refs";

/**
 * Links the comment panel to the medications on the page. Outside React: it changes with every item
 * that is pointed at, and only the timeline has to follow.
 */
function createSlot<T>() {
  let value: T | null = null;
  let owner: object | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Null only takes back what the same `by` has set. */
    set: (by: object, next: T | null) => {
      if (next === null && owner !== by) return;
      owner = next === null ? null : by;
      if (next === value) return;
      value = next;
      listeners.forEach((l) => l());
    },
  };
}

/** The open `@` list, as the timeline uses it. */
export interface Picker {
  /** The pointer is on this entry. Null: has left it. */
  hover: (entry: EntryKey | null) => void;
  /** Mentions the entry. */
  pick: (entry: EntryKey) => void;
}

const none = () => null;
const pointed = createSlot<DrugKey | EntryKey>();
const picker = createSlot<Picker>();

export const setPointedMed = pointed.set;
export const setPicker = picker.set;

/** Medication that is pointed at in the comment panel. */
export const usePointedMed = () => useSyncExternalStore(pointed.subscribe, pointed.get, none);
/** Null while no `@` list is open. */
export const usePicker = () => useSyncExternalStore(picker.subscribe, picker.get, none);
