import { describe, expect, it } from "vitest";
import type { ScidData } from "../scid/evaluate";
import { evaluateSchizotypal, findSchizotypal } from "../scid/schizotypal";

const spd = (values: Record<string, unknown>): ScidData =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [`chrschizotypal_${k}`, v]));
/** `n` of the 9 criteria at threshold, the others absent. */
const criteria = (n: number) => Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`szt22a${i + 1}`, i < n ? 2 : 0]));

describe("evaluateSchizotypal", () => {
  it("is null without ratings", () => {
    expect(evaluateSchizotypal(spd({ missing: 1, missing_spec: "M1" }))).toBeNull();
    expect(evaluateSchizotypal(spd({ szt22a1: -9, summ: 0 }))).toBeNull();
    expect(evaluateSchizotypal({})).toBeNull();
  });

  it("reads the form's result", () => {
    expect(evaluateSchizotypal(spd({ ...criteria(6), threshold_2: 6, other_dx: 0, summ: 1 }))).toMatchObject({
      state: "met",
      reason: null,
      count: { n: 6, of: 9, needed: 5 },
    });
    expect(evaluateSchizotypal(spd({ ...criteria(4), threshold_2: 4, other_dx: -3, summ: 0 }))).toMatchObject({
      state: "notMet",
      reason: "4 of 9 criteria, needs 5",
    });
  });

  it("says when another disorder explains the criteria, or might", () => {
    const at = (other_dx: unknown, summ: unknown) => evaluateSchizotypal(spd({ ...criteria(5), other_dx, summ }));
    expect(at(1, 0)).toMatchObject({ state: "notMet", field: "chrschizotypal_other_dx" });
    expect(at(3, 0)).toMatchObject({ state: "unclear", field: "chrschizotypal_other_dx" });
    expect(at(null, null)).toMatchObject({ state: "notAssessed", reason: "Criterion B isn’t recorded" });
  });

  it("doesn't take an unfinished form for 'not met'", () => {
    expect(evaluateSchizotypal(spd({ szt22a1: 2, summ: "NaN" }))).toMatchObject({ state: "notAssessed" });
  });

  it("uses this form's codes, not those of the main SCID", () => {
    const { criteria: c } = evaluateSchizotypal(spd({ szt22a1: 0, szt22a2: 1, szt22a3: 2, szt22a4: 3, szt22a5: -3 }))!;
    expect(c.slice(0, 5).map((i) => i.rating)).toEqual(["absent", "subthreshold", "threshold", "unclear", null]);
  });

  it.each(["n/a", "N/A", "NA", "none", "None.", "-", "no notes", "-3", "", null])("leaves out the note %j", (note) => {
    expect(evaluateSchizotypal(spd({ szt22a1: 1, szt22a1_notes: note }))!.criteria[0].note).toBeNull();
  });

  it("keeps real notes", () => {
    const note = "None at work, but often at school";
    expect(evaluateSchizotypal(spd({ szt22a1: 1, szt22a1_notes: note }))!.criteria[0].note).toBe(note);
  });
});

describe("findSchizotypal", () => {
  it("finds the visit at which it was rated", () => {
    const values = {
      baseline_arm_1: { chrscid_a1: 1 },
      screening_arm_1: spd({ ...criteria(1), summ: 0, interview_date: "2024-02-03T00:00:00" }),
    };
    expect(findSchizotypal(values)).toMatchObject({ event: "screening_arm_1", date: "2024-02-03" });
    expect(findSchizotypal({ screening_arm_1: spd({ missing: 1 }) })).toBeNull();
  });
});
