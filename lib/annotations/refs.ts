/** What a comment can refer to: a drug, one of its entries, or a variable at one visit (pure). */
import { eventLabel } from "../events";
import { doseKey, isOneDrug, type Lane, toLanes } from "../medication-lanes";
import { doseText, rowName } from "../medication-text";
import { compareByStart, FAMILY_ORDER, isUnknownMed, type TimelineRow } from "../medications";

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
  /** Of an entry: where it was recorded. */
  formPath?: string;
  facts: Fact[];
  /** ClassFamily key of a medication. Null if that isn't known any more. */
  family: string | null;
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
  /** What a mention says. */
  label: string;
  name: string;
  /** Dose, number of entries, or label of a variable. */
  detail: string;
  /** Of an entry. */
  dates?: string;
  /** `detail` isn't about the medication: not searched. */
  detailIsHint?: boolean;
  /** ClassFamily key of a medication. */
  family?: string;
  /** Which of the dated entries of its drug, by start, this stands for: [2] of 4. */
  steps?: { at: number[]; of: number };
  /** What a code for several drugs stands for. */
  members?: string;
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

/**
 * The names of some codes for several drugs list them all, in up to 280 characters:
 * "antihistamines: Benadryl Allergy Sinus, cetirizine/Zyrtec, …"
 */
function splitName(r: TimelineRow): { name: string; members?: string } {
  const at = isOneDrug(r) || isUnknownMed(r) ? -1 : r.med.medName.indexOf(": ");
  return at < 0 ? { name: rowName(r) } : { name: r.med.medName.slice(0, at), members: r.med.medName.slice(at + 2) };
}
export const mentionName = (r: TimelineRow) => splitName(r).name;

/** Dose and dates: what tells the entries of a drug apart. */
export const entryText = (r: TimelineRow) => `${entryDose(r)} · ${entryDates(r)}`;
const entryDose = (r: TimelineRow) => (doseText(r) ? doseKey(r.med) : "dose missing");
export const entryLabel = (r: TimelineRow) => `${mentionName(r)} · ${entryText(r)}`;

/** Records of a drug by start, or none if the code stands for several drugs. */
export const drugRows = (rows: TimelineRow[], medId: number) =>
  rows.filter((r) => r.med.medId === medId && isOneDrug(r)).sort(compareByStart);

/**
 * Each drug, followed by its entries if there are several. Codes for several drugs only have entries.
 * By class, in the order of the class buttons of the timeline, then by start.
 */
export function medicationSuggestions(rows: TimelineRow[]): Suggestion[] {
  const rank = (l: Lane) => FAMILY_ORDER.findIndex((f) => f.key === l.rows[l.rows.length - 1].family.key);
  const lanes = toLanes([...rows].sort(compareByStart)).sort((a, b) => rank(a) - rank(b));
  return lanes.flatMap(({ rows: own }): Suggestion[] => {
    const latest = own[own.length - 1];
    const family = latest.family.key;
    // An entry without dates has no place in the order.
    const dated = own.filter((r) => r.kind !== "undated");
    const steps = (of: TimelineRow[]) => ({ at: of.map((r) => dated.indexOf(r)).filter((i) => i >= 0), of: dated.length });
    const entries = own.map((r) => ({
      ...splitName(r),
      key: entryKey(r),
      label: entryLabel(r),
      detail: entryDose(r),
      dates: entryDates(r),
      family,
      steps: steps([r]),
    }));
    if (!isOneDrug(latest)) return entries;
    const name = rowName(latest);
    const drug = { key: drugKey(latest), label: name, name, family, steps: steps(own) };
    return own.length > 1
      ? [{ ...drug, detail: `all ${own.length} entries`, detailIsHint: true }, ...entries]
      : [{ ...drug, detail: entryDose(latest), dates: entryDates(latest) }];
  });
}

const DATES = /\d{4}-\d{2}-\d{2}/g;

/** One or two digits are the start of a dose: they would match nearly every date. */
export const isDoseWord = (word: string) => /^[\d.]{1,2}$/.test(word);

const atWordStart = (text: string, word: string) =>
  new RegExp(`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(text);

const hasWord = (text: string, word: string) =>
  isDoseWord(word)
    ? text
        .replace(DATES, "")
        .split(/[^\d.]+/)
        .some((n) => n.startsWith(word))
    : text.includes(word);

export const queryWords = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

/** A drug and its entries are one group, so that they stay together. */
const groupOf = ({ key }: Suggestion) => (key.kind === "variable" ? refId(key) : `${key.medId}`);

/**
 * Those with every word of the query in them: medications, then up to `maxVariables` variables. First where
 * all words match the start of a word: "at" is Ativan rather than loratadine.
 */
export function matchSuggestions(all: Suggestion[], query: string, maxVariables: number): Suggestion[] {
  const words = queryWords(query);
  const best = new Map<string, number>();
  const matches = all.filter((s) => {
    const text = [s.label, s.detailIsHint ? "" : s.detail, s.dates ?? "", s.members ?? ""].join(" ").toLowerCase();
    if (!words.every((w) => hasWord(text, w))) return false;
    const rank = words.every((w) => atWordStart(text, w)) ? 0 : 1;
    best.set(groupOf(s), Math.min(rank, best.get(groupOf(s)) ?? 1));
    return true;
  });
  const sorted = matches.sort((a, b) => best.get(groupOf(a))! - best.get(groupOf(b))!);
  const isVariable = (s: Suggestion) => s.key.kind === "variable";
  return [...sorted.filter((s) => !isVariable(s)), ...sorted.filter(isVariable).slice(0, maxVariables)];
}

/** What the list offers for an entry: a drug with a single entry is only listed as a drug. */
export const suggestionFor = (all: Suggestion[], entry: EntryKey): Suggestion | undefined =>
  all.find((s) => refId(s.key) === refId(entry)) ?? all.find((s) => s.key.kind === "drug" && s.key.medId === entry.medId);

/** False for an entry whose slot has another drug now. */
export const isAboutRow = (key: DrugKey | EntryKey, r: TimelineRow) =>
  key.medId === r.med.medId && (key.kind === "drug" || refId(key) === refId(entryKey(r)));

/** Of a code for several drugs: the one that the query found, unless its short name has the words already. */
export function matchedMember({ name, members }: Suggestion, words: string[]): string | null {
  const word = words.find((w) => !isDoseWord(w) && !name.toLowerCase().includes(w));
  if (!word || !members) return null;
  const all = members.split(/,\s*/);
  return all.find((m) => atWordStart(m.toLowerCase(), word)) ?? all.find((m) => m.toLowerCase().includes(word)) ?? null;
}
