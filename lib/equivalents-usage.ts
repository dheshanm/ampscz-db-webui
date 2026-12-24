/**
 * How many subjects take each drug of an equivalence table (pure; no DB).
 *
 * A record counts for a value only if the dose conversion would use that value for it: same class,
 * same key (see `doseFactor`). Matching on med_id alone would credit the asenapine patch with the
 * subjects on puberty blockers, whose med_id the table holds by mistake.
 */
import { doseKey } from "./medication-lanes";
import { cleanNumber, type DoseFields, effectiveDailyDose } from "./medications";
import {
  AP_CPZ_TABLE,
  AP_LEUCHT_TABLE,
  drugNameKey,
  EQUIVALENCE_TABLES,
  type EquivalenceStatus,
  type EquivalenceTable,
} from "./medication-equivalents";
import type { DoseTable } from "./medication-exposure";

/** One subject's records of one medication. */
export interface UsageRow {
  subject: string;
  medId: number;
  medName: string;
  medClass: string;
  /** Rows of forms_derived.medication_data. A change of dose is a new one. */
  entries: number;
}

export interface Usage {
  subjects: number;
  entries: number;
}

/** A medication of the class that the table doesn't mention at all, not even as pending or excluded. */
export interface UnlistedDrug extends Usage {
  medId: number;
  drug: string;
  /** A code for "medication known, name unknown": it can never have a value. */
  nameUnknown: boolean;
}

export interface TableUsage {
  /** By key, for values, pending and excluded drugs. */
  drugs: Record<string, Usage>;
  unlisted: UnlistedDrug[];
  /** med_class of the excluded drugs somebody takes, by key. It can differ from the class of the table. */
  excludedClass: Record<string, string>;
  /** Subjects with a record of the class. */
  classSubjects: number;
  /** Those with at least one record of the class that has no value. */
  withoutValue: number;
  /** Subjects taking at least one drug whose value has the status. */
  byStatus: Record<EquivalenceStatus, number>;
}

/** Spellings in the REDCap dictionary that differ from ours. */
const ALIASES: Record<string, string> = { dardiorexant: "daridorexant" };

/** What a record is matched to a drug by. */
type Medication = Pick<UsageRow, "medId" | "medName" | "medClass">;

/** The key the dose conversion looks the medication up by. */
const lookupKey = (t: EquivalenceTable, r: Medication) => (t.keyedBy === "med_id" ? String(r.medId) : drugNameKey(r.medName));

/**
 * Names an excluded drug can be listed under. More lenient than the lookup: combinations are listed
 * by their full name, which the lookup cuts at the first space.
 */
function excludedKeys(t: EquivalenceTable, r: Medication): string[] {
  const key = lookupKey(t, r);
  if (t.keyedBy === "med_id") return [key];
  return [ALIASES[key] ?? key, r.medName.split("/")[0].toLowerCase().trim()];
}

interface Match {
  /** Key of the drug in the table; the med_id of an unlisted one. */
  id: string;
  kind: "value" | "pending" | "excluded" | "unlisted";
}

/**
 * Finds the drug of the table that a record belongs to. null: it has nothing to do with the table.
 * Both the counts and the lists of subjects behind them use it, so that they can't disagree.
 */
export function drugMatcher(t: EquivalenceTable): (r: Medication) => Match | null {
  const keys = (list: { key: string | number }[]) => new Set(list.map((e) => String(e.key)));
  const values = keys(t.entries);
  const pending = keys(t.pending);
  const excluded = keys(t.excluded);
  return (r) => {
    const inClass = r.medClass === t.medClass;
    const key = lookupKey(t, r);
    if (inClass && values.has(key)) return { id: key, kind: "value" };
    // Excluded drugs count in every class: some are excluded because they belong to another one.
    const out = excludedKeys(t, r).find((k) => excluded.has(k));
    if (out) return { id: out, kind: "excluded" };
    if (!inClass) return null;
    return pending.has(key) ? { id: key, kind: "pending" } : { id: String(r.medId), kind: "unlisted" };
  };
}

const MATCHERS = EQUIVALENCE_TABLES.map((table) => ({ table, match: drugMatcher(table) }));

/**
 * The row of the Dose equivalents page that a medication belongs to, with or without a value.
 * null: it is on none of the tables. `hasValue`: its doses can be converted. `doseTable`: which of the two antipsychotic tables to use.
 */
export function findDrug(med: Medication, doseTable: DoseTable): { tableId: string; id: string; hasValue: boolean } | null {
  const notUsed = doseTable === "leucht" ? AP_CPZ_TABLE : AP_LEUCHT_TABLE;
  const tables = MATCHERS.filter((m) => m.table !== notUsed);
  const ownClass = tables.filter((m) => m.table.medClass === med.medClass);
  // The others list some drugs of another class as excluded, such as buspirone.
  for (const { table, match } of [...ownClass, ...tables]) {
    const found = match(med);
    if (found) return { tableId: table.id, id: found.id, hasValue: found.kind === "value" };
  }
  return null;
}

class Tally {
  private readonly subjects = new Set<string>();
  private entries = 0;
  add(r: UsageRow) {
    this.subjects.add(r.subject);
    this.entries += r.entries;
  }
  get usage(): Usage {
    return { subjects: this.subjects.size, entries: this.entries };
  }
}

export function tableUsage(t: EquivalenceTable, rows: UsageRow[]): TableUsage {
  const match = drugMatcher(t);
  const status = new Map(t.entries.map((e) => [String(e.key), e.status]));
  const drugs = new Map([...t.entries, ...t.pending, ...t.excluded].map((e) => [String(e.key), new Tally()]));
  const unlisted = new Map<number, { drug: string; tally: Tally }>();
  const excludedClass: Record<string, string> = {};
  const classSubjects = new Set<string>();
  const withoutValue = new Set<string>();
  const byStatus: Record<EquivalenceStatus, Set<string>> = {
    defect: new Set(),
    disputed: new Set(),
    unsourced: new Set(),
    outlier: new Set(),
    verified: new Set(),
  };

  for (const r of rows) {
    const inClass = r.medClass === t.medClass;
    if (inClass) classSubjects.add(r.subject);
    const m = match(r);
    if (m?.kind === "value") byStatus[status.get(m.id)!].add(r.subject);
    else if (inClass) withoutValue.add(r.subject);

    if (!m) continue;
    if (m.kind === "excluded") excludedClass[m.id] = r.medClass;
    if (m.kind === "unlisted") {
      if (!unlisted.has(r.medId)) unlisted.set(r.medId, { drug: r.medName.trim(), tally: new Tally() });
      unlisted.get(r.medId)!.tally.add(r);
    } else drugs.get(m.id)!.add(r);
  }

  return {
    drugs: Object.fromEntries([...drugs].map(([k, tally]) => [k, tally.usage])),
    unlisted: [...unlisted]
      .map(([medId, { drug, tally }]) => ({ medId, drug, nameUnknown: /name unknown/i.test(drug), ...tally.usage }))
      .sort((a, b) => b.subjects - a.subjects || a.drug.localeCompare(b.drug)),
    excludedClass,
    classSubjects: classSubjects.size,
    withoutValue: withoutValue.size,
    byStatus: {
      defect: byStatus.defect.size,
      disputed: byStatus.disputed.size,
      unsourced: byStatus.unsourced.size,
      outlier: byStatus.outlier.size,
      verified: byStatus.verified.size,
    },
  };
}

/** One record of a medication, with its dose. */
export interface DrugEntry extends Omit<UsageRow, "entries">, DoseFields {}

export interface SubjectDoses {
  subject: string;
  entries: number;
  /** The different doses, highest per day first, as on the medication timeline. null: a dose is missing. */
  doses: (string | null)[];
}

/** The records of one drug (see `Match.id`), by subject. */
export function subjectDoses(t: EquivalenceTable, id: string, entries: DrugEntry[]): SubjectDoses[] {
  const match = drugMatcher(t);
  const bySubject = new Map<string, DrugEntry[]>();
  for (const e of entries) {
    if (match(e)?.id !== id) continue;
    if (!bySubject.has(e.subject)) bySubject.set(e.subject, []);
    bySubject.get(e.subject)!.push(e);
  }
  return [...bySubject]
    .map(([subject, own]) => {
      // Without a dosage, the frequency of intermittent use says little: all of these are one "missing".
      const perDay = new Map(
        own.map((e) => {
          const known = cleanNumber(e.dosage) !== null;
          return [known ? doseKey(e) : null, known ? (effectiveDailyDose({ ...e, compliance: null }).mg ?? 0) : -1];
        }),
      );
      return { subject, entries: own.length, doses: [...perDay].sort((a, b) => b[1] - a[1]).map(([dose]) => dose) };
    })
    .sort((a, b) => a.subject.localeCompare(b.subject));
}

const INJECTION = / ACUTE INJECTION$/i;

/** "aripiprazole/Abilify ACUTE INJECTION" -> "aripiprazole, acute injection" and "Abilify". */
export function splitDrugName(drug: string): { name: string; brands: string } {
  const [generic, ...brands] = drug.replace(INJECTION, "").split("/");
  return { name: generic.trim() + (INJECTION.test(drug) ? ", acute injection" : ""), brands: brands.join(", ").trim() };
}
