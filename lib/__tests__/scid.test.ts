import { describe, expect, it } from "vitest";
import { CURRENT_MANIC, DIAGNOSES } from "../scid/catalog";
import { evaluateScid, hasRatings, missingReason, ratingOf, type ScidData, sectionCount } from "../scid/evaluate";
import { scidHistory } from "../scid/history";
import { orderVisits } from "../visits";

/** Values without the prefix of the variables: { d28: 3 } */
const scid = (values: Record<string, unknown>): ScidData =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [`chrscid_${k}`, v]));
const outcome = (key: string, values: Record<string, unknown>) => evaluateScid(scid(values))[key];

describe("catalog", () => {
  it("has unique keys, and a criteria section for each counted result", () => {
    expect(new Set(DIAGNOSES.map((d) => d.key)).size).toBe(DIAGNOSES.length);
    for (const d of DIAGNOSES)
      d.episodes.forEach((e, i) => {
        if (e.needed !== undefined) expect(d.criteria[i].count?.total, d.key).toBe(e.field);
      });
  });
});

describe("results", () => {
  it("reads a diagnosis with its severity and course", () => {
    expect(outcome("major-depressive", { d28: 3, d58: 3, d62: 2, d29: 2 })).toMatchObject({
      state: "met",
      time: "current",
      details: ["Moderate", "Recurrent"],
      field: "chrscid_d28",
    });
    expect(outcome("major-depressive", { d28: 3, d58: 1, d60: 2 })).toMatchObject({ time: "past", details: ["Full remission"] });
    expect(outcome("major-depressive", { d28: 3 })).toMatchObject({ state: "met", time: null });
  });

  it("accepts numbers and text", () => {
    expect(outcome("schizophrenia", { c10: "3", c52: "3" })).toMatchObject({ state: "met", time: "current" });
  });

  it.each(["NaN", "NaN ", -99, -3, -9, "", null, undefined])("takes %j for not assessed", (v) => {
    for (const [key, field] of [
      ["schizophrenia", "c10"],
      ["bipolar-2", "d9"],
      ["persistent-depressive", "a153"],
      ["cannabis", "e138_139"],
    ])
      expect(outcome(key, { [field]: v }), key).toMatchObject({ state: "notAssessed", reason: null, partial: false });
  });

  it("takes a formula's 0 and 1 for not met", () => {
    expect(outcome("bipolar-2", { d9: 0 }).state).toBe("notMet");
    expect(outcome("cyclothymic", { a138: 1 }).state).toBe("notMet");
  });

  it("says which criterion rules a diagnosis out", () => {
    expect(outcome("schizophrenia", { c3: 3, c6: 1, c10: "NaN" })).toMatchObject({
      state: "notMet",
      reason: "Coded absent: C. Signs for at least 6 months",
      field: "chrscid_c6",
    });
  });

  it("is unclear with inadequate information, unless something else rules it out", () => {
    expect(outcome("other-depressive", { d37: 3, d39: 4 })).toMatchObject({ state: "unclear" });
    expect(outcome("schizophrenia", { c3: 4 })).toMatchObject({ state: "unclear", field: "chrscid_c3" });
    expect(outcome("schizophrenia", { c3: 4, c2: 1 })).toMatchObject({ state: "notMet" });
  });

  it("reads the boxes that skip a module", () => {
    const skipped = evaluateScid(scid({ c1___1: 1, d1___1: "1", no_drug_lifetime___1: 1 }));
    for (const key of ["schizophrenia", "other-psychotic", "psychotic-substance", "major-depressive", "bipolar-1", "cannabis"])
      expect(skipped[key], key).toMatchObject({ state: "notMet", partial: false });
    expect(skipped["alcohol"].state).toBe("notAssessed");
    // Not ticked says nothing.
    expect(outcome("schizophrenia", { c1___1: 0 }).state).toBe("notAssessed");
  });

  it("keeps a result that is recorded in spite of a skip box", () => {
    expect(outcome("major-depressive", { d28: 3, d1___1: 1 }).state).toBe("met");
  });

  it("doesn't take an empty 'last month' box for 'past'", () => {
    expect(outcome("other-bipolar", { d23: 3, d25___1: 0 }).time).toBeNull();
    expect(outcome("other-bipolar", { d23: 3, d25___1: 1 }).time).toBe("current");
  });
});

describe("use disorders", () => {
  it("takes 2 criteria, and grades by their number", () => {
    expect(outcome("cannabis", { e138_139: 1 })).toMatchObject({ state: "notMet", reason: "1 of 11 criteria, needs 2" });
    expect(outcome("cannabis", { e138_139: 2 })).toMatchObject({ state: "met", time: "current", details: ["Mild"] });
    expect(outcome("cannabis", { e138_139: 5, e165_166: 1 }).details).toEqual(["Moderate", "Early remission"]);
    expect(outcome("cannabis", { e138_139: 6 }).details).toEqual(["Severe"]);
    expect(outcome("inhalants", { e144_145: 3 }).count).toEqual({ n: 3, of: 10, needed: 2 });
  });

  it("falls back to the time before the past 12 months", () => {
    expect(outcome("alcohol", { e13_14: 0, e33: 4, e36___2: 1 })).toMatchObject({
      state: "met",
      time: "past",
      details: ["Moderate", "Sustained remission"],
      field: "chrscid_e33",
    });
  });

  it("is only partly settled if the earlier time wasn't assessed", () => {
    expect(outcome("cannabis", { e40: 1 })).toMatchObject({ state: "notMet", partial: true });
    expect(outcome("cannabis", { e40: 1, e195: 1 })).toMatchObject({ state: "notMet", partial: false });
  });
});

describe("sectionCount", () => {
  const symptoms = { a58: 3, a59: 2, a60: 1, a61: 3, a62: 1, a63: 1, a66: 1 };

  it("counts racing thoughts once, unlike the form", () => {
    expect(sectionCount(scid({ ...symptoms, a67: 3 }), CURRENT_MANIC)).toEqual({ n: 2, of: 7, needed: 3, formTotal: 3 });
    expect(sectionCount(scid({ ...symptoms, a67: "NaN" }), CURRENT_MANIC)?.formTotal).toBeNull();
  });

  it("asks for a fourth symptom if the mood is only irritable", () => {
    expect(sectionCount(scid({ ...symptoms, a55: 0, a56: 1 }), CURRENT_MANIC)?.needed).toBe(4);
    expect(sectionCount(scid({ ...symptoms, a55: 1, a56: 1 }), CURRENT_MANIC)?.needed).toBe(3);
    expect(sectionCount(scid(symptoms), CURRENT_MANIC)?.needed).toBe(3);
  });

  it("is null without ratings", () => {
    expect(sectionCount(scid({ a58: -3 }), CURRENT_MANIC)).toBeNull();
  });
});

describe("record", () => {
  it("tells ratings from a record that only says it is missing", () => {
    const missing = scid({ missing: 1, missing_spec: "M2", scid_type: 6 });
    expect(hasRatings(missing)).toBe(false);
    expect(missingReason(missing)).toBe("No show");
    expect(missingReason(scid({ missing: 1, missing_spec: -3 }))).toBe("No reason given");
    expect(missingReason(scid({ missing: -3 }))).toBeNull();
    expect(hasRatings(scid({ a1: 1 }))).toBe(true);
    expect(ratingOf(scid({ b1: 4 }), "b1")).toBe("unclear");
  });
});

describe("history", () => {
  const visit = (event: string, date: string | null) => ({ event, date });
  const events = (vs: { event: string }[]) => vs.map((v) => v.event.replace("_arm_1", ""));

  it("puts a conversion visit where its date belongs", () => {
    const planned = [
      visit("month_24_arm_1", "2026-01-10"),
      visit("baseline_arm_1", "2024-01-10"),
      visit("month_12_arm_1", "2025-01-10"),
    ];
    expect(events(orderVisits([...planned, visit("conversion_arm_1", "2024-08-01")]))).toEqual([
      "baseline",
      "conversion",
      "month_12",
      "month_24",
    ]);
    expect(events(orderVisits([...planned, visit("conversion_arm_1", null)])).at(-1)).toBe("conversion");
    expect(events(orderVisits([visit("baseline_arm_1", null), visit("conversion_arm_1", "2024-08-01")]))).toEqual([
      "baseline",
      "conversion",
    ]);
  });

  const record = (event: string, values: Record<string, unknown>) => ({
    event: `${event}_arm_1`,
    data: scid({ a1: 1, ...values }),
  });
  const mdd = (records: ReturnType<typeof record>[]) => scidHistory(records).map((v) => v.outcomes["major-depressive"]);

  it("keeps an earlier diagnosis in mind", () => {
    const all = mdd([record("baseline", { d28: 3 }), record("month_12", {}), record("month_24", {})]);
    expect(all.map((o) => [o.state, o.metEarlier])).toEqual([
      ["met", null],
      ["notAssessed", "baseline_arm_1"],
      ["notAssessed", "baseline_arm_1"],
    ]);
  });

  it("does so next to 'not met' too: a follow-up often skips past episodes", () => {
    const all = mdd([record("baseline", { d28: 3 }), record("month_12", { d1___1: 1 }), record("month_24", { d28: 1 })]);
    expect(all.map((o) => [o.state, o.metEarlier])).toEqual([
      ["met", null],
      ["notMet", "baseline_arm_1"],
      ["notMet", "baseline_arm_1"],
    ]);
  });

  it("names the last visit at which it was met, and never a later one", () => {
    const all = mdd([record("baseline", {}), record("month_12", { d28: 3 }), record("month_24", { d28: 3 })]);
    expect(all.map((o) => o.metEarlier)).toEqual([null, null, null]);
    expect(mdd([record("baseline", { d28: 3 }), record("month_12", { d28: 3 }), record("month_24", {})])[2].metEarlier).toBe(
      "month_12_arm_1",
    );
  });

  it("keeps an earlier use disorder in mind when only the past year was asked about", () => {
    const visits = scidHistory([record("baseline", { e138_139: 4 }), record("month_12", { e40: 1 })]);
    expect(visits[1].outcomes.cannabis).toMatchObject({ state: "notMet", partial: true, metEarlier: "baseline_arm_1" });
  });

  it("shows why a planned visit has no SCID, and leaves out other visits without one", () => {
    const missing = { missing: 1, missing_spec: "M5" };
    const visits = scidHistory([
      record("baseline", {}),
      { event: "month_3_arm_1", data: scid(missing) },
      { event: "month_12_arm_1", data: scid(missing) },
      { event: "month_24_arm_1", data: scid({ scid_type: 6 }) },
    ]);
    expect(visits.map((v) => v.missing)).toEqual([null, "Dropped out", "No ratings recorded"]);
  });

  it("ignores codes in the date of the interview", () => {
    expect(scidHistory([record("baseline", { interview_date: "1903-03-03T00:00:00" })])[0].date).toBeNull();
  });
});
