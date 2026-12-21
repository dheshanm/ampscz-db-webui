import { describe, expect, it } from "vitest";
import { type BranchingContext, checkBranchingSyntax, evaluateBranching } from "../branching";

const ctx = (values: Record<string, unknown>, extra: BranchingContext["values"] = {}): BranchingContext => ({
  event: "baseline_arm_1",
  values: { baseline_arm_1: values, ...extra },
});
const show = (expr: string, c: BranchingContext, now?: Date) =>
  evaluateBranching(expr, c, now ? () => now : undefined).show;

describe("branching: comparisons", () => {
  it("compares numbers and numeric strings equally", () => {
    expect(show("[a] = 1", ctx({ a: 1 }))).toBe(true);
    expect(show("[a] = '1'", ctx({ a: 1 }))).toBe(true);
    expect(show('[a] = "1"', ctx({ a: "1" }))).toBe(true);
    expect(show("[a] = 2", ctx({ a: 1 }))).toBe(false);
    expect(show("[a] == 1", ctx({ a: 1 }))).toBe(true);
  });

  it("supports <> and != the same way", () => {
    expect(show("[a] <> 1", ctx({ a: 2 }))).toBe(true);
    expect(show("[a] != 1", ctx({ a: 2 }))).toBe(true);
    expect(show("[a]<>-1", ctx({ a: -1 }))).toBe(false);
  });

  it("treats missing values as blank", () => {
    expect(show("[a] = ''", ctx({}))).toBe(true);
    expect(show("[a] <> ''", ctx({}))).toBe(false);
    expect(show("[a] <> ''", ctx({ a: 0 }))).toBe(true);
    expect(show("[a] = 0", ctx({}))).toBe(false);
    expect(show("[a] > 3", ctx({}))).toBe(false);
    expect(show("[a] < 3", ctx({}))).toBe(false);
  });

  it("orders numbers and ISO dates", () => {
    expect(show("[a] >= 3 and [a] <= 5", ctx({ a: 4 }))).toBe(true);
    expect(show("[d] < '2024-01-01'", ctx({ d: "2023-06-01T00:00:00" }))).toBe(true);
    expect(show("[d] <> '1903-03-03'", ctx({ d: "1903-03-03T00:00:00" }))).toBe(false);
  });
});

describe("branching: boolean structure", () => {
  it("binds and tighter than or", () => {
    expect(show("[a]=1 or [b]=1 and [c]=1", ctx({ a: 1, b: 0, c: 0 }))).toBe(true);
    expect(show("([a]=1 or [b]=1) and [c]=1", ctx({ a: 1, b: 0, c: 0 }))).toBe(false);
  });

  it("is case-insensitive and ignores newlines", () => {
    expect(show("[a]='1' AND\n[b]='2' Or [c]=3", ctx({ a: 1, b: 2 }))).toBe(true);
  });

  it("treats a bare value as non-blank and non-zero", () => {
    expect(show("[a]", ctx({ a: "x" }))).toBe(true);
    expect(show("[a]", ctx({ a: 0 }))).toBe(false);
    expect(show("[a]", ctx({}))).toBe(false);
  });
});

describe("branching: references", () => {
  it("reads checkbox options, defaulting to 0", () => {
    const c = ctx({ m___1: 1, m____9: 1 });
    expect(show("[m(1)] = 1", c)).toBe(true);
    expect(show("[m(2)] = 1", c)).toBe(false);
    expect(show("[m(2)] = 0", c)).toBe(true);
    expect(show("[m(-9)] = '1'", c)).toBe(true);
  });

  it("reads other events", () => {
    const c = ctx({ d: "2024-02-01T00:00:00" }, { screening_arm_1: { consent: "2024-01-15T00:00:00" } });
    expect(show("[d] < [screening_arm_1][consent]", c)).toBe(false);
    expect(show("[screening_arm_1][consent] <> ''", c)).toBe(true);
    expect(show("[screening_arm_2][consent] <> ''", c)).toBe(false);
  });
});

describe("branching: datediff", () => {
  const c = ctx({ on: "2024-01-01T00:00:00", off: "2024-01-08T00:00:00" });

  it("returns absolute days by default and signed on request", () => {
    expect(show("datediff([off], [on], 'd', 'ymd') = 7", c)).toBe(true);
    expect(show('datediff([off], [on], "d", "ymd", true) < 0', c)).toBe(true);
    expect(show("datediff([on], [off], 'd', true) = 7", c)).toBe(true);
  });

  it("supports other units and today", () => {
    expect(show("datediff([on], [off], 'h') = 168", c)).toBe(true);
    const now = new Date(Date.UTC(2025, 0, 1, 12));
    expect(show("datediff([on], 'today', 'y') > 0.99", c, now)).toBe(true);
  });

  it("is blank when a date is missing", () => {
    expect(show("datediff([on], [missing], 'd') > 6", c)).toBe(false);
    expect(show("datediff([on], [missing], 'd') = ''", c)).toBe(true);
  });
});

describe("branching: errors", () => {
  it("rejects operands with the operator stripped (old dictionary damage)", () => {
    expect(() => checkBranchingSyntax("[x]''")).toThrow(/missing operator/);
    expect(() => checkBranchingSyntax("datediff([a],[b],'d')0")).toThrow();
    const r = evaluateBranching("[x]-1 and [x]''", ctx({ x: 1 }));
    expect(r.show).toBeNull();
    expect(r.error).toBeTruthy();
  });

  it("reports unknown functions instead of guessing", () => {
    expect(evaluateBranching("frobnicate([a]) = 1", ctx({ a: 1 })).show).toBeNull();
  });

  it("supports if() and arithmetic", () => {
    expect(show("if([a]=1, 5, 0) + [b] = 7", ctx({ a: 1, b: 2 }))).toBe(true);
    expect(show("[a] - 1 = 0", ctx({ a: 1 }))).toBe(true);
  });
});
