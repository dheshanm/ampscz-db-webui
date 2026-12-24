/** What a link to the Medications tab can set. Class and gap highlights are not part of it. */
import type { DoseTable } from "./medication-exposure";
import { fromUtcMs, toUtcMs, type Window } from "./medications";

export interface MedicationViewState {
  /** The selected range. null = from the first record, */
  from: string | null;
  /** to consent. */
  to: string | null;
  /** Full history */
  full: boolean;
  /** The part of the full history that is shown. null = all of it. */
  view: Window | null;
  /** Equivalence table of the antipsychotics. */
  table: DoseTable;
}

/** Unlike a pattern alone, this also refuses "2024-02-31". */
const isDate = (s: string | null | undefined): s is string =>
  !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUtcMs(s)) && fromUtcMs(toUtcMs(s)) === s;

/** Anything invalid counts as not set. Dates outside the history are clamped where they are used. */
export function parseViewState(query: string): MedicationViewState {
  const p = new URLSearchParams(query);
  const date = (key: string) => {
    const v = p.get(key);
    return isDate(v) ? v : null;
  };
  const [start, end, ...rest] = (p.get("view") ?? "").split("..");
  return {
    from: date("from"),
    to: date("to"),
    full: p.get("full") === "1",
    view: isDate(start) && isDate(end) && start < end && rest.length === 0 ? { start, end } : null,
    table: p.get("eq") === "leucht" ? "leucht" : "standard",
  };
}

/** The query with this state in it. Defaults are left out, other parameters (`site`…) are kept. */
export function withViewState(query: string, { from, to, full, view, table }: MedicationViewState): string {
  const p = new URLSearchParams(query);
  const values = {
    from,
    to,
    full: full ? "1" : null,
    view: view && `${view.start}..${view.end}`,
    eq: table === "standard" ? null : table,
  };
  for (const [key, value] of Object.entries(values)) {
    if (value) p.set(key, value);
    else p.delete(key);
  }
  return p.toString();
}
