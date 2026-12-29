import { describe, expect, it } from "vitest";
import type { ScidData } from "../scid/evaluate";
import { summarizeVisit } from "../scid/visit";

const scid = (values: Record<string, unknown>): ScidData =>
  Object.fromEntries(Object.entries({ a1: 1, ...values }).map(([k, v]) => [`chrscid_${k}`, v]));
const at = (event: string, visits: Record<string, Record<string, unknown>>) =>
  summarizeVisit(Object.fromEntries(Object.entries(visits).map(([e, v]) => [`${e}_arm_1`, scid(v)])), `${event}_arm_1`)!;

describe("summarizeVisit", () => {
  it("is null without ratings", () => {
    const values = { baseline_arm_1: { chrscid_missing: 1 } };
    expect(summarizeVisit(values, "baseline_arm_1")).toBeNull();
    expect(summarizeVisit(values, "month_12_arm_1")).toBeNull();
  });

  it("puts current before past, unclear and earlier ones, and counts the others", () => {
    const s = at("month_12", {
      baseline: { d3: 3 },
      month_12: { d28: 3, d58: 1, e138_139: 4, c10: 4, d3: 1 },
    });
    expect(s.diagnoses.map((d) => d.key)).toEqual(["cannabis", "major-depressive", "schizophrenia", "bipolar-1"]);
    expect(s.diagnoses[3].outcome).toMatchObject({ state: "notMet", metEarlier: "baseline_arm_1" });
    expect(s.diagnoses.length + s.nNotMet + s.nNotAssessed).toBe(29);
  });

  describe("new since the previous SCID", () => {
    const newSince = (visits: Record<string, Record<string, unknown>>, event = "month_12") =>
      at(event, visits).diagnoses.find((d) => d.key === "major-depressive")?.newSince;

    it("needs that SCID to say 'not met'", () => {
      expect(newSince({ baseline: { d28: 1 }, month_12: { d28: 3 } })).toBe("baseline_arm_1");
      expect(newSince({ baseline: {}, month_12: { d28: 3 } })).toBeNull();
      expect(newSince({ baseline: { d28: 3 } }, "baseline")).toBeNull();
    });

    it("isn't said of a diagnosis that was met before that", () => {
      expect(newSince({ baseline: { d28: 3 }, month_12: { d28: 1 }, month_24: { d28: 3 } }, "month_24")).toBeNull();
    });

    it("skips visits without a SCID", () => {
      const s = summarizeVisit(
        { baseline_arm_1: scid({ d28: 1 }), month_12_arm_1: { chrscid_missing: 1 }, month_24_arm_1: scid({ d28: 3 }) },
        "month_24_arm_1",
      );
      expect(s?.diagnoses[0].newSince).toBe("baseline_arm_1");
    });
  });

  it("counts mood symptoms if there are any, and substances if asked", () => {
    const s = at("baseline", { baseline: { a2: 3, a3: 2, a58: 1, e52: 1, e60: 3, e68: 3 } });
    expect(s.moodCounts.map((c) => [c.label, c.period, c.count.n])).toEqual([["Depressive symptoms", "Current episode", 1]]);
    expect(s.substanceCounts.map((c) => [c.label, c.period, c.count.n, c.items.length])).toEqual([
      ["Cannabis", "Past year", 2, 11],
    ]);
  });

  it("tells absent psychotic symptoms from those not asked about", () => {
    const [delusions] = at("baseline", { baseline: { b1: 3, b2: 1, b3: 2, b4: 4 } }).symptoms;
    expect(delusions.notable.map((i) => [i.label, i.rating])).toEqual([
      ["Reference", "threshold"],
      ["Grandiose", "subthreshold"],
      ["Somatic", "unclear"],
    ]);
    expect([delusions.nAbsent, delusions.nNotAssessed]).toEqual([1, 9]);
  });
});
