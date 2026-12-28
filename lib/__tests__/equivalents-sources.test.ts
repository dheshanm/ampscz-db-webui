import { describe, expect, it } from "vitest";
import { otherSources, publishesValue } from "../equivalents-sources";
import { type EquivalenceEntry, EQUIVALENCE_TABLES } from "../medication-equivalents";

/**
 * The behaviour under test is a property of the two functions, so the cases are written out rather
 * than found in the data. An earlier version reached into the tables for a drug exhibiting each
 * case, and every one of those drugs changed status when the values were checked against the
 * printed papers — a test that breaks when the data it illustrates is corrected is testing the
 * wrong thing. The data invariants that *should* hold whatever the values say are below.
 */
const entry = (over: Partial<EquivalenceEntry> = {}): EquivalenceEntry => ({
  key: 1,
  drug: "test drug",
  value: 10,
  source: "woods2003",
  status: "verified",
  ...over,
});

describe("sources of a dose equivalent", () => {
  it("keeps every alternative when the source in use is not among them", () => {
    const e = entry({ alternatives: [{ source: "icsad2", value: 20 }] });
    expect(otherSources(e)).toEqual(e.alternatives);
    expect(publishesValue(e)).toBe(true);
  });

  it("leaves out the source in use when the data lists it again at the same value", () => {
    const e = entry({
      alternatives: [
        { source: "woods2003", value: 10 },
        { source: "icsad2", value: 20 },
      ],
    });
    expect(otherSources(e).map((a) => a.source)).toEqual(["icsad2"]);
    expect(publishesValue(e)).toBe(true);
  });

  it("does not credit a source with a value it does not give, and keeps the one it does", () => {
    const e = entry({ alternatives: [{ source: "woods2003", value: 25 }] });
    expect(publishesValue(e)).toBe(false);
    expect(otherSources(e)).toContainEqual({ source: "woods2003", value: 25 });
  });

  it("credits no source for an unsourced value", () => {
    expect(publishesValue(entry({ status: "unsourced" }))).toBe(false);
  });

  it("names each source once per drug", () => {
    for (const table of EQUIVALENCE_TABLES)
      for (const e of table.entries) {
        const named = otherSources(e).map((a) => a.source);
        if (publishesValue(e)) named.push(e.source);
        expect(new Set(named).size, `${table.id}: ${e.drug}`).toBe(named.length);
      }
  });
});
