import { describe, expect, it } from "vitest";
import { otherSources, publishesValue } from "../equivalents-sources";
import { AD_TABLE, AP_CPZ_TABLE, EQUIVALENCE_TABLES, type EquivalenceTable } from "../medication-equivalents";

const entryOf = (table: EquivalenceTable, name: string) => table.entries.find((e) => e.drug.startsWith(name))!;

describe("sources of a dose equivalent", () => {
  it("keeps every alternative when the source in use is not among them", () => {
    const entry = entryOf(AP_CPZ_TABLE, "brexpiprazole");
    expect(otherSources(entry)).toEqual(entry.alternatives);
    expect(publishesValue(entry)).toBe(true);
  });

  it("leaves out the source in use when the data lists it again", () => {
    const entry = entryOf(AP_CPZ_TABLE, "cariprazine");
    expect(entry.alternatives!.map((a) => a.source)).toContain(entry.source);
    expect(otherSources(entry).map((a) => a.source)).toEqual(["icsad2"]);
    expect(publishesValue(entry)).toBe(true);
  });

  it("does not credit a source with a value it does not give, and keeps the one it does", () => {
    const entry = entryOf(AP_CPZ_TABLE, "lurasidone");
    expect(publishesValue(entry)).toBe(false);
    expect(otherSources(entry)).toContainEqual({ source: entry.source, value: 1000 });
  });

  it("credits no source for an unsourced value", () => {
    expect(publishesValue(entryOf(AD_TABLE, "citalopram"))).toBe(false);
  });

  it("names each source once per drug", () => {
    for (const table of EQUIVALENCE_TABLES)
      for (const entry of table.entries) {
        const named = otherSources(entry).map((a) => a.source);
        if (publishesValue(entry)) named.push(entry.source);
        expect(new Set(named).size, `${table.id}: ${entry.drug}`).toBe(named.length);
      }
  });
});
