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
}

/** A drug that belongs in the table but whose factor is not yet agreed. `candidate` is a proposal, not in use. */
export interface PendingEntry {
  key: string | number;
  drug: string;
  candidate: number | null;
  source?: string;
  reason: string;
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
