/** What a comment can refer to: a drug, one of its entries, or a variable at one visit (pure). */
import { eventLabel } from "../events";
import { doseKey, isOneDrug, toLanes } from "../medication-lanes";
import { doseText, rowName } from "../medication-text";
import { compareByStart, type TimelineRow } from "../medications";

/** All records of a drug. */
export interface DrugKey {
  kind: "drug";
  medId: number;
}

/** One record. The place in the form identifies it; `medId` tells if it has another drug by now. */
export interface EntryKey {
  kind: "entry";
  sourceForm: string;
  medIdx: number;
  medId: number;
}

export interface VariableKey {
  kind: "variable";
  event: string;
  form: string;
  field: string;
}

export type RefKey = DrugKey | EntryKey | VariableKey;

export interface Fact {
  label: string;
  value: string;
}

/** What the data has now for a reference. */
export interface RefInfo {
  label: string;
  /** Page that shows it. */
  path: string;
  facts: Fact[];
  /** Why it isn't what it was, if so. */
  problem: string | null;
}

/** As part of a comment. `label` is from when it was written. */
export interface ThreadRef extends RefInfo {
  key: RefKey;
  inline: boolean;
}

/** Offered after `@`. */
export interface Suggestion {
  key: RefKey;
  label: string;
  detail: string;
  /** `detail` isn't about the medication: not searched. */
  detailIsHint?: boolean;
}

/** Equal for equal keys. */
export function refId(key: RefKey): string {
  switch (key.kind) {
    case "drug":
      return `drug:${key.medId}`;
    case "entry":
      return `entry:${key.sourceForm}:${key.medIdx}:${key.medId}`;
    case "variable":
      return `variable:${key.event}:${key.form}:${key.field}`;
  }
}

export const variableLabel = ({ field, event }: VariableKey) => `${field} · ${eventLabel(event)}`;

export const drugKey = (r: TimelineRow): DrugKey => ({ kind: "drug", medId: r.med.medId });
export const entryKey = ({ med }: TimelineRow): EntryKey => ({
  kind: "entry",
  sourceForm: med.sourceForm,
  medIdx: med.medIdx,
  medId: med.medId,
});

export function entryDates(r: TimelineRow): string {
  const { start, end } = r;
  if (!start.date && !end.date) return "no dates";
  return r.ongoing && start.date ? `since ${start.date}` : `${start.date ?? "?"} to ${end.date ?? "?"}`;
}

/** Dose and dates: what tells the entries of a drug apart. */
export const entryText = (r: TimelineRow) => `${doseText(r) ? doseKey(r.med) : "dose missing"} · ${entryDates(r)}`;
export const entryLabel = (r: TimelineRow) => `${rowName(r)} · ${entryText(r)}`;

/** Records of a drug by start, or none if the code stands for several drugs. */
export const drugRows = (rows: TimelineRow[], medId: number) =>
  rows.filter((r) => r.med.medId === medId && isOneDrug(r)).sort(compareByStart);

/** Each drug, followed by its entries if there are several. Codes for several drugs only have entries. */
export function medicationSuggestions(rows: TimelineRow[]): Suggestion[] {
  return toLanes([...rows].sort(compareByStart)).flatMap(({ rows: own }): Suggestion[] => {
    const latest = own[own.length - 1];
    const entries = own.map((r) => ({ key: entryKey(r), label: entryLabel(r), detail: entryText(r) }));
    if (!isOneDrug(latest)) return entries;
    const drug = { key: drugKey(latest), label: rowName(latest) };
    return own.length > 1
      ? [{ ...drug, detail: `all ${own.length} entries`, detailIsHint: true }, ...entries]
      : [{ ...drug, detail: entryText(latest) }];
  });
}

const DATES = /\d{4}-\d{2}-\d{2}/g;

/** One or two digits are the start of a dose: they would match nearly every date. */
const hasWord = (text: string, word: string) =>
  /^[\d.]{1,2}$/.test(word)
    ? text
        .replace(DATES, "")
        .split(/[^\d.]+/)
        .some((n) => n.startsWith(word))
    : text.includes(word);

/** Those with every word of the query in them. */
export function matchSuggestions(all: Suggestion[], query: string, limit: number): Suggestion[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = all.filter((s) => {
    const text = (s.detailIsHint ? s.label : `${s.label} ${s.detail}`).toLowerCase();
    return words.every((w) => hasWord(text, w));
  });
  return matches.slice(0, limit);
}
