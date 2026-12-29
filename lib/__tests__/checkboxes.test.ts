import { describe, expect, it } from "vitest";
import { evaluateBranching } from "../branching";
import { isChecked, isUnchecked, pickCheckboxes } from "../choices";
import { fieldHasValue, type FieldDef } from "../display";

const field = { name: "f", type: "checkbox", choices: [{ code: "1", label: "One" }] } as unknown as FieldDef;

describe("stored checkbox values", () => {
  it.each([1, "1", true, "True"])("%j is checked", (v) => {
    expect([isChecked(v), isUnchecked(v)]).toEqual([true, false]);
  });
  it.each([0, "0", false, "False", "", null, undefined])("%j is unchecked", (v) => {
    expect([isChecked(v), isUnchecked(v)]).toEqual([false, true]);
  });
  it.each([-3, "-9"])("the missing-data code %j is neither", (v) => {
    expect([isChecked(v), isUnchecked(v)]).toEqual([false, false]);
  });

  it("only count as a value if they say something", () => {
    expect(fieldHasValue(field, { f___1: 0, f___2: "False" })).toBe(false);
    expect(fieldHasValue(field, { f___1: 0, f____9: 1 })).toBe(true);
    expect(fieldHasValue(field, { f___1: "True" })).toBe(true);
    expect(fieldHasValue(field, { f___1: -3 })).toBe(true);
    expect(fieldHasValue(field, { f: 1, ff___1: 1 })).toBe(false);
  });

  it("are told apart by branching logic however they are stored", () => {
    const show = (v: unknown) => evaluateBranching("[f(1)] = '1'", { event: "e", values: { e: { f___1: v } } }).show;
    expect([1, "1", "True", true].map(show)).toEqual([true, true, true, true]);
    expect([0, "False", undefined, -3].map(show)).toEqual([false, false, false, false]);
    expect(evaluateBranching("[f(1)] = '0'", { event: "e", values: { e: { f___1: "False" } } }).show).toBe(true);
  });
});

describe("pickCheckboxes", () => {
  it("takes the options of the given fields, also missing-data codes, and nothing else", () => {
    const data = { f___1: 1, f____9: 0, g___1: 1, f: 2, ff___1: 1, some_form_complete: 2 };
    expect(pickCheckboxes(data, new Set(["f"]))).toEqual({ f___1: 1, f____9: 0 });
    expect(pickCheckboxes(data, new Set())).toEqual({});
  });
});
