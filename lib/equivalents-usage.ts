/**
 * How many subjects take each drug of an equivalence table (pure; no DB).
 *
 * A record counts for a value only if the dose conversion would use that value for it: same class,
 * same key (see `doseFactor`). Matching on med_id alone would credit the asenapine patch with the
 * subjects on puberty blockers, whose med_id the table holds by mistake.
 */
import { drugNameKey, type EquivalenceStatus, type EquivalenceTable } from "./medication-equivalents";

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

/** The key the dose conversion looks the medication up by. */
const lookupKey = (t: EquivalenceTable, r: UsageRow) => (t.keyedBy === "med_id" ? String(r.medId) : drugNameKey(r.medName));

/**
 * Names an excluded drug can be listed under. More lenient than the lookup: combinations are listed
 * by their full name, which the lookup cuts at the first space.
 */
function excludedKeys(t: EquivalenceTable, r: UsageRow): string[] {
  const key = lookupKey(t, r);
  if (t.keyedBy === "med_id") return [key];
  return [ALIASES[key] ?? key, r.medName.split("/")[0].toLowerCase().trim()];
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
  const status = new Map(t.entries.map((e) => [String(e.key), e.status]));
  const pending = new Set(t.pending.map((p) => String(p.key)));
  const excluded = new Set(t.excluded.map((e) => String(e.key)));

  const drugs = new Map([...status.keys(), ...pending, ...excluded].map((k) => [k, new Tally()]));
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
    const key = lookupKey(t, r);
    if (inClass) classSubjects.add(r.subject);

    const s = inClass ? status.get(key) : undefined;
    if (s) {
      drugs.get(key)!.add(r);
      byStatus[s].add(r.subject);
      continue;
    }
    if (inClass) withoutValue.add(r.subject);

    // Excluded drugs count in every class: some are excluded because they belong to another one.
    const out = excludedKeys(t, r).find((k) => excluded.has(k));
    if (out) {
      drugs.get(out)!.add(r);
      excludedClass[out] = r.medClass;
    } else if (inClass && pending.has(key)) drugs.get(key)!.add(r);
    else if (inClass) {
      if (!unlisted.has(r.medId)) unlisted.set(r.medId, { drug: r.medName.trim(), tally: new Tally() });
      unlisted.get(r.medId)!.tally.add(r);
    }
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

const INJECTION = / ACUTE INJECTION$/i;

/** "aripiprazole/Abilify ACUTE INJECTION" -> "aripiprazole, acute injection" and "Abilify". */
export function splitDrugName(drug: string): { name: string; brands: string } {
  const [generic, ...brands] = drug.replace(INJECTION, "").split("/");
  return { name: generic.trim() + (INJECTION.test(drug) ? ", acute injection" : ""), brands: brands.join(", ").trim() };
}
