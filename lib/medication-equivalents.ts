/**
 * Dose equivalence tables.
 *
 * The values live in `lib/equivalents/*.json`, one file per table, each entry carrying its own
 * source id, a status and the published alternatives. `lib/equivalents/sources.json` holds the
 * citations. Data rather than code, so a reviewer who reads neither TypeScript nor Python can
 * check a factor against its paper, and so a change shows up as a one-line diff.
 *
 * The same files are the canonical copy in ampscz-formsdb (`formsdb/equivalents/`), which
 * loads them in `constants.py`. `pnpm equivalents:check` fails if the two copies differ; the
 * numbers themselves are checked against the pipeline's output by `pnpm test:parity`.
 *
 * Provenance and the open questions: `docs/medication-equivalents-sources.md`.
 */
import apCpzJson from "./equivalents/antipsychotic-chlorpromazine.json";
import apLeuchtJson from "./equivalents/antipsychotic-haloperidol-leucht.json";
import adHayasakaJson from "./equivalents/antidepressant-fluoxetine-hayasaka.json";
import bzdAshtonJson from "./equivalents/benzodiazepine-diazepam-ashton.json";
import sourcesJson from "./equivalents/sources.json";

/**
 * How far a value can be trusted:
 * - `verified` matches the source it cites
 * - `outlier` matches its source, but that source disagrees with current consensus
 * - `disputed` published sources disagree, so a choice is needed
 * - `unsourced` no published source was found
 * - `defect` a known error (a swap, a wrong key, a typo), held pending sign-off
 */
export type EquivalenceStatus = "verified" | "outlier" | "disputed" | "unsourced" | "defect";

/** Statuses that need a human decision, in the order the review page shows them. */
export const NEEDS_REVIEW: readonly EquivalenceStatus[] = ["defect", "disputed", "unsourced", "outlier"];

/** The same drug on another published scale, converted to this table's units. */
export interface Alternative {
  source: string;
  value: number;
  /**
   * What this comparison value was checked against. Same shape as an entry's.
   *
   * A comparison carries weight only if it is itself traceable: "Inada 2.5" and "WHO DDD 600" look
   * equally solid in a table, but one is read off a nitrazepam-anchored list and the other is a
   * drug-consumption statistic. Shown as a mark beside the source name, so an unchecked alternative
   * is visibly unchecked.
   */
  verified?: Verification;
}

/**
 * The check that a value really is what its source prints, recorded so a reviewer can repeat it.
 *
 * Without this the `verified` status was an assertion with nothing behind it: six first-generation
 * values were marked "matches the source it cites, digit for digit" against a Davis table that
 * turned out to print different numbers. `locus` is the part a reviewer can turn to, so a
 * disagreement is settled by opening the paper rather than by arguing from memory.
 */
export interface Verification {
  /** Source id whose printed table was read. Usually, but not always, the entry's own `source`. */
  source: string;
  /** Where in it, precisely enough to find: "Table 1, p. 665". */
  locus: string;
  /** ISO date of the check. */
  date: string;
  /** What the source prints, where that is not simply this entry's value. */
  printed?: string;
  /** ATC code, for a value read from the WHO index, where that identifies the row better than a page. */
  atc?: string;
}

export interface EquivalenceEntry {
  /** `med_id` for the antipsychotic tables, a lowercased drug name for the others. */
  key: string | number;
  drug: string;
  value: number;
  source: string;
  status: EquivalenceStatus;
  note?: string;
  alternatives?: Alternative[];
  /** What this value was checked against. Required by test for `status: "verified"`. */
  verified?: Verification;
}

/** A drug that belongs in the table but whose factor is not yet agreed. `candidate` is a proposal, not in use. */
export interface PendingEntry {
  key: string | number;
  drug: string;
  candidate: number | null;
  source?: string;
  reason: string;
  /** What the candidate was checked against, where one has been proposed from a published figure. */
  verified?: Verification;
}

/** A drug deliberately left out, so that the absence reads as a decision rather than an oversight. */
export interface ExcludedEntry {
  key: string | number;
  drug: string;
  reason: string;
}

export interface EquivalenceTable {
  id: string;
  label: string;
  shortLabel: string;
  unit: string;
  anchor: string;
  formula: string;
  valueMeaning: string;
  keyedBy: "med_id" | "drug_name";
  keyRule?: string;
  medClass: string;
  provenance: string;
  /** An open question about what the table should cover, as opposed to what a value should be. */
  scopeQuestion?: string;
  entries: EquivalenceEntry[];
  pending: PendingEntry[];
  excluded: ExcludedEntry[];
}

export interface EquivalenceSource {
  /** Short label for a column header, e.g. "Leucht 2016 DDD". Spelled out, not derived. */
  short: string;
  citation: string;
  pmid?: string;
  doi?: string;
  url?: string;
  method: string;
  /** What the source's own authors warn about, where they warn. */
  caveat?: string;
}

const table = (json: unknown) => json as EquivalenceTable;

export const AP_CPZ_TABLE = table(apCpzJson);
export const AP_LEUCHT_TABLE = table(apLeuchtJson);
export const BZD_TABLE = table(bzdAshtonJson);
export const AD_TABLE = table(adHayasakaJson);

/** Every table, in the order the review page lists them. */
export const EQUIVALENCE_TABLES: readonly EquivalenceTable[] = [AP_CPZ_TABLE, AP_LEUCHT_TABLE, BZD_TABLE, AD_TABLE];

export const SOURCES = (sourcesJson as { sources: Record<string, EquivalenceSource> }).sources;

/** What the web UI adds to a table. Not in the JSON files, which are shared with ampscz-formsdb. */
interface TableDisplay {
  /** Tab name: what the table covers, and which table it is. */
  group: string;
  name: string;
  /** Members of the class in running text, e.g. "471 subjects have an antipsychotic entry". */
  noun: string;
  /** The drug the doses are converted to. */
  reference: string;
  /** mg of the reference drug a value stands for. null: the value is already the factor per mg. */
  referenceDose: number | null;
  /** The columns of medication_derived computed with the table, or the measure in words with `webOnly`. null: none. */
  usedBy: string | null;
  /** The measure is computed in the web UI only: medication_derived has no column for it. */
  webOnly?: boolean;
}

const DISPLAY: Record<string, TableDisplay> = {
  ap_cpz_standard: {
    group: "Antipsychotics",
    name: "Standard",
    noun: "an antipsychotic",
    reference: "haloperidol",
    referenceDose: 50,
    usedBy: "ap_hal_eq_mg_*",
  },
  ap_hal_leucht: {
    group: "Antipsychotics",
    name: "Leucht",
    noun: "an antipsychotic",
    reference: "haloperidol",
    referenceDose: null,
    usedBy: "ap_hal_eq_mg_*_leucht",
  },
  bzd_diazepam_ashton: {
    group: "Benzodiazepines",
    name: "Ashton",
    noun: "a benzodiazepine",
    reference: "diazepam",
    referenceDose: 5,
    usedBy: "bzd_eq_mg_*",
  },
  ad_fluoxetine_hayasaka: {
    group: "Antidepressants",
    name: "Hayasaka",
    noun: "an antidepressant",
    reference: "fluoxetine",
    referenceDose: 40,
    usedBy: "antidepressant exposure",
    webOnly: true,
  },
};

export const tableDisplay = (t: EquivalenceTable): TableDisplay => DISPLAY[t.id];

/** mg of the reference drug that 1 mg of the drug equals: the factor `doseFactor` applies. */
export function factorPerMg(t: EquivalenceTable, value: number): number {
  const { referenceDose } = tableDisplay(t);
  return referenceDose === null ? value : referenceDose / value;
}

/** Key of a medication in the tables keyed by drug name: the first word of its generic name. */
export const drugNameKey = (medName: string) => medName.split("/")[0].toLowerCase().split(" ")[0];

export const getSource = (id: string): EquivalenceSource | undefined => SOURCES[id];

/** key -> value, for the hot lookup in `doseFactor`. */
function lookup(t: EquivalenceTable): Record<string | number, number> {
  const out: Record<string | number, number> = {};
  for (const e of t.entries) out[e.key] = e.value;
  return out;
}

/** Antipsychotics by med_id: dose equivalent to 50 (haloperidol = 50). mg haloperidol = mg × 50 / value. */
export const AP_EQUIVALENT_DOSE: Readonly<Record<number, number>> = lookup(AP_CPZ_TABLE);

/** Antipsychotics by med_id, Leucht table. mg haloperidol = mg × value. */
export const AP_LEUCHT_FACTOR: Readonly<Record<number, number>> = lookup(AP_LEUCHT_TABLE);

/** Benzodiazepines and Z-drugs by name: dose equivalent to 5 mg diazepam. mg diazepam = mg × 5 / value. */
export const BZD_EQUIVALENT_DOSE: Readonly<Record<string, number>> = lookup(BZD_TABLE);

/** Antidepressants by name: dose equivalent to 40 mg fluoxetine. mg fluoxetine = mg × 40 / value. */
export const AD_EQUIVALENT_DOSE: Readonly<Record<string, number>> = lookup(AD_TABLE);
