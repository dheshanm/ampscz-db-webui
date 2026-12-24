import { describe, expect, it } from "vitest";
import { type DrugEntry, findDrug, splitDrugName, subjectDoses, tableUsage, type UsageRow } from "../equivalents-usage";
import {
  AD_TABLE,
  AP_CPZ_TABLE,
  AP_LEUCHT_TABLE,
  BZD_TABLE,
  EQUIVALENCE_TABLES,
  factorPerMg,
  tableDisplay,
} from "../medication-equivalents";
import { doseFactor } from "../medication-exposure";
import type { MedRow } from "../medications";

const row = (subject: string, medId: number, medName: string, medClass: string, entries = 1): UsageRow => ({
  subject,
  medId,
  medName,
  medClass,
  entries,
});

describe("tableUsage", () => {
  it("counts subjects once and adds up their entries", () => {
    const u = tableUsage(AP_CPZ_TABLE, [
      row("A", 235, "quetiapine/Seroquel", "ANTIPSYCHOTIC", 3),
      row("B", 235, "quetiapine/Seroquel", "ANTIPSYCHOTIC"),
    ]);
    expect(u.drugs["235"]).toEqual({ subjects: 2, entries: 4 });
    expect(u.drugs["305"]).toEqual({ subjects: 0, entries: 0 });
  });

  it("counts a value only for its own class, like the dose conversion", () => {
    const u = tableUsage(AP_CPZ_TABLE, [row("A", 732, "Puberty blockers", "UNCATEGORIZED")]);
    expect(u.drugs["732"].subjects).toBe(0);
    expect(u.classSubjects).toBe(0);
    expect(u.unlisted).toEqual([]);
  });

  it("merges the med_ids of one drug name without counting a subject twice", () => {
    const u = tableUsage(AD_TABLE, [
      row("A", 52, "bupropion/Wellbutrin", "ANTIDEPRESSANT", 2),
      row("A", 428, "bupropion/Wellbutrin SR/Wellbutrin XL", "ANTIDEPRESSANT"),
      row("B", 428, "bupropion/Wellbutrin SR/Wellbutrin XL", "ANTIDEPRESSANT"),
    ]);
    expect(u.drugs.bupropion).toEqual({ subjects: 2, entries: 4 });
  });

  it("counts excluded drugs in any class, under the dictionary's spelling", () => {
    const u = tableUsage(BZD_TABLE, [
      row("A", 411, "buspirone/Buspar", "NONBENZO ANXIOLYTIC"),
      row("B", 292, "Dardiorexant/Quviviq", "UNCATEGORIZED"),
    ]);
    expect(u.drugs.buspirone.subjects).toBe(1);
    expect(u.drugs.daridorexant.subjects).toBe(1);
    expect(u.excludedClass).toEqual({ buspirone: "NONBENZO ANXIOLYTIC", daridorexant: "UNCATEGORIZED" });
    expect(u.withoutValue).toBe(0);
  });

  it("finds an excluded combination by its full name, not as its first component", () => {
    const u = tableUsage(AD_TABLE, [row("A", 146, "amitriptyline+ chlordiazepoxide/Limbitrol*", "ANTIDEPRESSANT")]);
    expect(u.drugs["amitriptyline+ chlordiazepoxide"].subjects).toBe(1);
    expect(u.drugs.amitriptyline.subjects).toBe(0);
    expect(u.withoutValue).toBe(1);
  });

  it("reports drugs of the class that the table doesn't mention", () => {
    const rows = [
      row("A", 75, "prochlorperazine/Compazine", "ANTIPSYCHOTIC"),
      row("B", 333, "ANTIPSYCHOTIC BUT NAME UNKNOWN", "ANTIPSYCHOTIC"),
      row("B", 305, "aripiprazole/Abilify", "ANTIPSYCHOTIC"),
    ];
    const standard = tableUsage(AP_CPZ_TABLE, rows);
    expect(standard.unlisted.map((d) => [d.medId, d.nameUnknown])).toEqual([
      [333, true],
      [75, false],
    ]);
    expect(standard).toMatchObject({ classSubjects: 2, withoutValue: 2 });
    // The Leucht table has prochlorperazine.
    expect(tableUsage(AP_LEUCHT_TABLE, rows).unlisted.map((d) => d.medId)).toEqual([333]);
  });

  it("counts a subject once per status", () => {
    const u = tableUsage(BZD_TABLE, [
      row("A", 40, "lorazepam/Ativan", "BENZODIAZEPINE"),
      row("A", 286, "alprazolam/Xanax", "BENZODIAZEPINE"),
      row("A", 276, "diazepam/Valium", "BENZODIAZEPINE"),
    ]);
    expect(u.byStatus).toMatchObject({ outlier: 1, verified: 1, defect: 0 });
  });
});

describe("findDrug", () => {
  const find = (medId: number, medName: string, medClass: string, table: "standard" | "leucht" = "standard") => {
    const found = findDrug({ medId, medName, medClass }, table);
    return found && [found.tableId, found.id];
  };

  it("finds antipsychotics in the selected table", () => {
    expect(find(235, "quetiapine/Seroquel", "ANTIPSYCHOTIC")).toEqual([AP_CPZ_TABLE.id, "235"]);
    expect(find(235, "quetiapine/Seroquel", "ANTIPSYCHOTIC", "leucht")).toEqual([AP_LEUCHT_TABLE.id, "235"]);
    // Only the Leucht table lists it; the other shows it as unlisted, by the same med_id.
    expect(find(75, "prochlorperazine/Compazine", "ANTIPSYCHOTIC")).toEqual([AP_CPZ_TABLE.id, "75"]);
    expect(find(75, "prochlorperazine/Compazine", "ANTIPSYCHOTIC", "leucht")).toEqual([AP_LEUCHT_TABLE.id, "75"]);
  });

  it("finds the others by name, whichever antipsychotic table is selected", () => {
    for (const table of ["standard", "leucht"] as const) {
      expect(find(428, "bupropion/Wellbutrin SR/Wellbutrin XL", "ANTIDEPRESSANT", table)).toEqual([AD_TABLE.id, "bupropion"]);
      expect(find(40, "lorazepam/Ativan", "BENZODIAZEPINE", table)).toEqual([BZD_TABLE.id, "lorazepam"]);
    }
  });

  it("finds excluded drugs of another class", () => {
    expect(find(411, "buspirone/Buspar", "NONBENZO ANXIOLYTIC")).toEqual([BZD_TABLE.id, "buspirone"]);
  });

  it("tells whether the drug has a value", () => {
    const hasValue = (medId: number, medName: string, medClass: string, table: "standard" | "leucht" = "standard") =>
      findDrug({ medId, medName, medClass }, table)?.hasValue;
    expect(hasValue(1, "sertraline/Zoloft", "ANTIDEPRESSANT")).toBe(true);
    expect(hasValue(1, "vortioxetine/Brintellix", "ANTIDEPRESSANT")).toBe(false);
    expect(hasValue(411, "buspirone/Buspar", "NONBENZO ANXIOLYTIC")).toBe(false);
    expect(hasValue(75, "prochlorperazine/Compazine", "ANTIPSYCHOTIC")).toBe(false);
    expect(hasValue(75, "prochlorperazine/Compazine", "ANTIPSYCHOTIC", "leucht")).toBe(true);
  });

  it("agrees with the dose conversion on which drugs have a value", () => {
    const CLASSES = { ANTIPSYCHOTIC: "ap", BENZODIAZEPINE: "bzd", ANTIDEPRESSANT: "ad" } as const;
    for (const t of EQUIVALENCE_TABLES) {
      const cls = CLASSES[t.medClass as keyof typeof CLASSES];
      for (const e of [...t.entries, ...t.pending, ...t.excluded]) {
        const med = { medId: t.keyedBy === "med_id" ? Number(e.key) : 0, medName: e.drug, medClass: t.medClass } as MedRow;
        for (const table of ["standard", "leucht"] as const) {
          expect(findDrug(med, table)?.hasValue, `${e.drug}, ${table}`).toBe(doseFactor(med, cls, table) !== null);
        }
      }
    }
  });

  it("has nothing for drugs on none of the tables", () => {
    expect(find(1, "lithium/Lithobid", "MOOD STABILIZER")).toBeNull();
    expect(find(732, "Puberty blockers", "UNCATEGORIZED")).toBeNull();
    expect(find(777, "Medication unknown", "SPECIAL CODE")).toBeNull();
  });
});

describe("subjectDoses", () => {
  const entry = (subject: string, over: Partial<DrugEntry> = {}): DrugEntry => ({
    subject,
    medId: 305,
    medName: "aripiprazole/Abilify",
    medClass: "ANTIPSYCHOTIC",
    dosage: 10,
    use: 1,
    frequencyPerMonth: null,
    ...over,
  });

  it("lists each dose once, highest per day first and missing last", () => {
    const entries = [
      entry("B", { dosage: -9 }),
      entry("B", { dosage: 5 }),
      entry("B", { dosage: 20, use: 2, frequencyPerMonth: 3 }),
      entry("B"),
      entry("B"),
      entry("A"),
    ];
    expect(subjectDoses(AP_CPZ_TABLE, "305", entries)).toEqual([
      { subject: "A", entries: 1, doses: ["10 mg"] },
      { subject: "B", entries: 5, doses: ["10 mg", "5 mg", "20 mg × 3/mo", null] },
    ]);
  });

  it("lists whom the count counted", () => {
    const entries = [
      entry("A", { medId: 732, medName: "Puberty blockers", medClass: "UNCATEGORIZED" }),
      entry("B", { medId: 75, medName: "prochlorperazine/Compazine" }),
      entry("C", { medId: 735, medName: "xanomeline+trospium-chloride/Cobenfy" }),
      entry("D"),
    ];
    const usage = tableUsage(
      AP_CPZ_TABLE,
      entries.map((e) => ({ ...e, entries: 1 })),
    );
    const listed = (id: string) => subjectDoses(AP_CPZ_TABLE, id, entries).map((s) => s.subject);
    for (const [id, { subjects }] of Object.entries(usage.drugs)) expect(listed(id)).toHaveLength(subjects);
    expect(listed("732")).toEqual([]);
    // Not listed in the table: found by med_id.
    expect(listed("75")).toEqual(["B"]);
  });
});

describe("factorPerMg", () => {
  it("is the factor the dose conversion applies", () => {
    const med = (over: Partial<MedRow>) => over as MedRow;
    for (const e of AP_CPZ_TABLE.entries) {
      expect(factorPerMg(AP_CPZ_TABLE, e.value)).toBe(doseFactor(med({ medId: Number(e.key) }), "ap", "standard"));
    }
    for (const e of AP_LEUCHT_TABLE.entries) {
      expect(factorPerMg(AP_LEUCHT_TABLE, e.value)).toBe(doseFactor(med({ medId: Number(e.key) }), "ap", "leucht"));
    }
    for (const e of BZD_TABLE.entries) {
      expect(factorPerMg(BZD_TABLE, e.value)).toBe(doseFactor(med({ medName: e.drug }), "bzd", "standard"));
    }
    for (const e of AD_TABLE.entries) {
      expect(factorPerMg(AD_TABLE, e.value)).toBe(doseFactor(med({ medName: e.drug }), "ad", "standard"));
    }
  });

  it("knows how to show every table", () => {
    for (const t of EQUIVALENCE_TABLES) expect(tableDisplay(t)).toBeDefined();
  });
});

describe("splitDrugName", () => {
  it("separates the generic name, brands and form", () => {
    expect(splitDrugName("aripiprazole/Abilify ACUTE INJECTION")).toEqual({
      name: "aripiprazole, acute injection",
      brands: "Abilify",
    });
    expect(splitDrugName("olanzapine/Zyprexa/Symbyax/Lybalvi ")).toEqual({
      name: "olanzapine",
      brands: "Zyprexa, Symbyax, Lybalvi",
    });
    expect(splitDrugName("diazepam")).toEqual({ name: "diazepam", brands: "" });
  });
});
