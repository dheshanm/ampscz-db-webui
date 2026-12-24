import { describe, expect, it } from "vitest";
import { splitDrugName, tableUsage, type UsageRow } from "../equivalents-usage";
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
