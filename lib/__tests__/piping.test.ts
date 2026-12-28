import { describe, expect, it } from "vitest";
import { evaluateBranching } from "../branching";
import { checkboxFieldName, isMissingCode, parseChoices } from "../choices";
import { type FieldDef, isHeadingText } from "../display";
import { pipeText, refKey, type RefField, refsIn, resolveRefs, splitRefs } from "../piping";
import { pickField, recordPathMatch, routes } from "../routes";

const field = (name: string, type = "text", choices = "", validation: string | null = null): RefField => ({
  name,
  form: "f",
  type,
  label: `Label of ${name}`,
  choices: parseChoices(choices, type),
  validation,
});
const FIELDS = new Map(
  [
    field("offset", "text", "", "date_ymd"),
    field("name", "dropdown", "12, Aripiprazole | 13, Other"),
    field("symptoms", "checkbox", "1, Low mood | 2, Anxiety"),
    field("dose"),
  ].map((f) => [f.name, f]),
);
const resolve = (text: string, here: Record<string, unknown>, other: Record<string, Record<string, unknown>> = {}) =>
  resolveRefs(refsIn(text).map(refKey), {
    event: "month_1_arm_1",
    values: { month_1_arm_1: here, ...other },
    fields: FIELDS,
    hrefFor: (f, e) => (e === "month_1_arm_1" ? `/${e}/${f.name}` : null),
  });
const pipe = (text: string, here: Record<string, unknown>, other = {}) => pipeText(text, resolve(text, here, other));

describe("splitRefs", () => {
  it("finds plain, event and checkbox references", () => {
    expect(splitRefs("On [offset]. [baseline_arm_1][dose]mg [symptoms(-9)]")).toEqual([
      "On ",
      { name: "offset" },
      ". ",
      { event: "baseline_arm_1", name: "dose" },
      "mg ",
      { name: "symptoms", code: "-9" },
    ]);
  });

  it("leaves brackets in prose alone", () => {
    for (const s of ["[lose/gain]", "[including naps]", '[MDMA, "molly"]', "[...]", "[such as (a) or (b)]"])
      expect(splitRefs(s)).toEqual([s]);
  });

  it("round-trips through refKey", () => {
    for (const s of ["[a]", "[baseline_arm_1][a]", "[a(2)]", "[screening_arm_2][a(-9)]"]) expect(refKey(refsIn(s)[0])).toBe(s);
  });
});

describe("resolveRefs", () => {
  it("formats dates and shows the label of a choice", () => {
    expect(pipe("Stopped on [offset].", { offset: "2024-03-01T00:00:00" })).toBe("Stopped on 2024-03-01.");
    expect(pipe("Still taking [name]?", { name: 12 })).toBe("Still taking Aripiprazole?");
    expect(resolve("[name]", { name: 12 })["[name]"]).toMatchObject({ code: "12", state: "value" });
    expect(pipe("[name]", { name: 99 })).toBe("99");
  });

  it("reads another event only when it is named", () => {
    const other = { baseline_arm_1: { dose: 5 } };
    expect(pipe("[baseline_arm_1][dose] [dose]", { dose: 10 }, other)).toBe("5 10");
    expect(resolve("[baseline_arm_1][dose]", {}, other)["[baseline_arm_1][dose]"]).toMatchObject({
      event: "baseline_arm_1",
      href: null,
    });
  });

  it("shows checkboxes the way REDCap does", () => {
    const data = { symptoms___1: 1, symptoms___2: "1" };
    expect(pipe("[symptoms]", data)).toBe("Low mood, Anxiety");
    expect(pipe("[symptoms(1)] [symptoms(2)]", { symptoms___1: 1, symptoms___2: 0 })).toBe("Checked Unchecked");
    expect(resolve("[symptoms]", { symptoms___1: 0, symptoms____9: 1 })["[symptoms]"]).toMatchObject({
      text: "-9",
      state: "missing",
    });
  });

  it("tells blank, missing-data code and unknown variable apart", () => {
    expect(resolve("[offset]", {})["[offset]"]).toMatchObject({ text: "", state: "blank" });
    expect(resolve("[offset]", { offset: "1903-03-03T00:00:00+00:00" })["[offset]"]).toMatchObject({
      text: "1903-03-03",
      state: "missing",
    });
    expect(pipe("[offset] in [DRUG]", {})).toBe("____ in [DRUG]");
  });
});

describe("isMissingCode", () => {
  it("knows codes as numbers, strings and timestamps", () => {
    for (const v of [-9, "-3", "1909-09-09", "1903-03-03T00:00:00", "1901-01-01T12:30:00"]) expect(isMissingCode(v)).toBe(true);
    for (const v of [9, 0, "", null, undefined, "2024-03-01T00:00:00"]) expect(isMissingCode(v)).toBe(false);
  });
});

describe("branching reads", () => {
  const reads = (expr: string, values: Record<string, unknown>) =>
    evaluateBranching(expr, { event: "month_1_arm_1", values: { month_1_arm_1: values } }).reads;

  it("lists only the values that decided the result", () => {
    expect(reads("[a]=1 or [b]=1 or [c]=1", { a: 0, b: 1 })).toEqual(["[a]", "[b]"]);
    expect(reads("[a]=1 and [b]=1", { a: 0 })).toEqual(["[a]"]);
    expect(reads("[a]=1 and [a]<>2 and [baseline_arm_1][c(2)]=0", { a: 1 })).toEqual(["[a]", "[baseline_arm_1][c(2)]"]);
  });

  it("is empty when the logic can't be parsed", () => {
    expect(reads("[a]''", { a: 1 })).toEqual([]);
  });
});

describe("isHeadingText", () => {
  const text = (label: string, type = "descriptive") => isHeadingText({ label, type } as FieldDef);
  it("accepts short titles, not sentences or references", () => {
    expect(text("Medication 4")).toBe(true);
    expect(text("Medication 4 Stopped on [offset]. DO NOT MODIFY!")).toBe(false);
    expect(text("Proceed to 1.C.3")).toBe(false);
    expect(text("Have you selected gallery mode?")).toBe(false);
    expect(text("")).toBe(false);
    expect(text("Medication 4", "text")).toBe(false);
  });
});

describe("links to a variable", () => {
  it("keeps the scope next to the field", () => {
    expect(routes.form("S1", "e_arm_1", "f")).toBe("/subjects/S1/e_arm_1/f");
    expect(routes.form("S1", "e_arm_1", "f", { site: "YA" }, "dose")).toBe("/subjects/S1/e_arm_1/f?site=YA&field=dose");
    expect(pickField({ field: ["dose", "x"] })).toBe("dose");
    expect(pickField({ field: "" })).toBeUndefined();
  });

  it("encodes the key of a drug", () => {
    const [path, query] = routes.equivalents("ad_fluoxetine_hayasaka", "amitriptyline+ chlordiazepoxide").split("?");
    expect(path).toBe("/equivalents");
    expect(Object.fromEntries(new URLSearchParams(query))).toEqual({
      table: "ad_fluoxetine_hayasaka",
      row: "amitriptyline+ chlordiazepoxide",
    });
  });

  it("accepts exported checkbox columns", () => {
    expect(checkboxFieldName("symptoms____9")).toBe("symptoms");
    expect(checkboxFieldName("dose")).toBe("dose");
  });

  it("recognises form pages only", () => {
    expect(recordPathMatch("/subjects/S1/baseline_arm_1/f")).toEqual({ id: "S1", event: "baseline_arm_1", form: "f" });
    expect(recordPathMatch("/subjects/S1/longitudinal/f")).toBeNull();
    expect(recordPathMatch("/subjects/S1/medications")).toBeNull();
  });
});
