import { describe, expect, it } from "vitest";
import {
  checkboxKey,
  extraCheckboxOptions,
  keysForField,
  parseChoices,
  selectedCodes,
} from "../choices";
import {
  cohortFromEvents,
  eventLabel,
  eventShortLabel,
  parseEvent,
  sortEvents,
} from "../events";
import { cleanLabel, fmtDayDose, fmtTotal, formatValue, humanize } from "../format";
import { binIndex, makeBins, summarize } from "../stats";
import { type FieldDef, layoutBlocks } from "../display";

describe("parseChoices", () => {
  it("parses radio choices, keeping commas inside labels", () => {
    expect(parseChoices("1, Yes, often | 0, No", "radio")).toEqual([
      { code: "1", label: "Yes, often" },
      { code: "0", label: "No" },
    ]);
  });

  it("handles negative and alphanumeric codes", () => {
    expect(parseChoices("M1, M1 - Refusal | -9, Missing", "dropdown")).toEqual([
      { code: "M1", label: "M1 - Refusal" },
      { code: "-9", label: "Missing" },
    ]);
  });

  it("does not parse calc formulas", () => {
    expect(parseChoices("sum([a],[b])", "calc")).toEqual([]);
  });

  it("synthesises yesno choices", () => {
    expect(parseChoices(null, "yesno").map((c) => c.code)).toEqual(["1", "0"]);
  });
});

describe("checkbox keys", () => {
  it("encodes negative codes the way REDCap exports them", () => {
    expect(checkboxKey("chrdemo_gender_identity", "-9")).toBe("chrdemo_gender_identity____9");
    expect(checkboxKey("chrdemo_gender_identity", "2")).toBe("chrdemo_gender_identity___2");
  });

  it("finds selected checkbox codes", () => {
    const choices = parseChoices("1, A | 2, B | -9, Missing", "checkbox");
    const data = { f___1: 1, f___2: 0, f____9: "1" };
    expect(selectedCodes(data, "f", "checkbox", choices)).toEqual(["1", "-9"]);
    expect(keysForField("f", "checkbox", choices)).toEqual(["f___1", "f___2", "f____9"]);
  });

  it("surfaces missing-data codes and stale options not in the dictionary", () => {
    const choices = parseChoices("1, A", "checkbox");
    const data = { f___1: 1, f____9: 1, f___1901_01_01: 0, f___7: 1, other: 1 };
    expect(extraCheckboxOptions(data, "f", choices)).toEqual([
      { key: "f____9", code: "-9", checked: true, missingCode: true },
      { key: "f___1901_01_01", code: "1901-01-01", checked: false, missingCode: true },
      { key: "f___7", code: "7", checked: true, missingCode: false },
    ]);
  });

  it("finds selected radio code from numeric value", () => {
    const choices = parseChoices("1, A | 2, B", "radio");
    expect(selectedCodes({ r: 2 }, "r", "radio", choices)).toEqual(["2"]);
    expect(selectedCodes({}, "r", "radio", choices)).toEqual([]);
  });
});

describe("events", () => {
  it("parses arm and cohort", () => {
    expect(parseEvent("month_12_arm_2")).toEqual({ timepoint: "month_12", arm: 2, cohort: "HC" });
    expect(parseEvent("weird")).toEqual({ timepoint: "weird", arm: null, cohort: null });
  });

  it("sorts in canonical timepoint order, not alphabetically", () => {
    expect(
      sortEvents([
        "month_10_arm_1",
        "baseline_arm_1",
        "month_2_arm_1",
        "floating_forms_arm_1",
        "screening_arm_1",
        "month_24_arm_1",
      ]),
    ).toEqual([
      "screening_arm_1",
      "baseline_arm_1",
      "month_2_arm_1",
      "month_10_arm_1",
      "month_24_arm_1",
      "floating_forms_arm_1",
    ]);
  });

  it("labels events", () => {
    expect(eventLabel("month_3_arm_1")).toBe("Month 3");
    expect(eventLabel("floating_forms_arm_2")).toBe("Floating forms");
    expect(eventShortLabel("baseline_arm_1")).toBe("BL");
  });

  it("derives cohort from events", () => {
    expect(cohortFromEvents(["screening_arm_2", "baseline_arm_2"])).toBe("HC");
    expect(cohortFromEvents([])).toBeNull();
  });
});

describe("format", () => {
  it("tells a prescribed from a taken daily dose, and keeps small ones", () => {
    expect([4 / 3, (4 / 3) * 0.95, 20, 0].map(fmtDayDose)).toEqual(["1.33", "1.27", "20", "0"]);
    expect(fmtDayDose(0.0042)).toBe("0.0042");
    expect(fmtTotal(10952.46)).toBe("10,952.5");
  });

  it("formats pipeline ISO dates and times", () => {
    expect(formatValue("2022-03-01T00:00:00", "date_ymd")).toBe("2022-03-01");
    expect(formatValue("1900-01-01T13:45:00", "time")).toBe("13:45");
    expect(formatValue("2022-03-01T09:30:00", "datetime_ymd")).toBe("2022-03-01 09:30");
    expect(formatValue("2024-07-25T00:00:00+00:00", "date_ymd")).toBe("2024-07-25");
    expect(formatValue("2024-07-25T09:30:00.000Z")).toBe("2024-07-25 09:30");
    expect(formatValue(3.5)).toBe("3.5");
  });

  it("humanizes names and cleans labels", () => {
    expect(humanize("perceived_stress_scale")).toBe("Perceived Stress Scale");
    expect(cleanLabel("A&nbsp;&amp;&nbsp;B ")).toBe("A & B");
  });
});

describe("stats", () => {
  it("summarizes", () => {
    const s = summarize([1, 2, 3, 4])!;
    expect(s.median).toBe(2.5);
    expect(s.q1).toBe(1.75);
    expect(s.mean).toBe(2.5);
    expect(summarize([])).toBeNull();
  });

  it("uses one bin per integer for rating scales", () => {
    const bins = makeBins([0, 1, 1, 4]);
    expect(bins.map((b) => b.label)).toEqual(["0", "1", "2", "3", "4"]);
    expect(binIndex(bins, 4)).toBe(4);
  });

  it("uses equal-width bins for continuous data and closes the last bin", () => {
    const vals = Array.from({ length: 100 }, (_, i) => i / 10);
    const bins = makeBins(vals);
    expect(bins.length).toBe(10);
    expect(binIndex(bins, 9.9)).toBe(9);
    expect(binIndex(bins, 0)).toBe(0);
  });
});

describe("layoutBlocks", () => {
  const field = (name: string, type: string, matrixGroup: string | null): FieldDef => ({
    name,
    form: "f",
    sectionHeader: null,
    type,
    label: name,
    choices: parseChoices("1, A | 2, B", type),
    choicesRaw: "1, A | 2, B",
    note: null,
    validation: null,
    min: null,
    max: null,
    identifier: false,
    branching: null,
    matrixGroup,
  });

  it("groups radio fields sharing a matrix group", () => {
    const blocks = layoutBlocks([field("a", "radio", "m"), field("b", "radio", "m")]);
    expect(blocks.map((b) => b.kind)).toEqual(["matrix"]);
  });

  it("never draws a dropdown as a matrix", () => {
    const blocks = layoutBlocks([field("a", "dropdown", "m"), field("b", "dropdown", "m")]);
    expect(blocks.map((b) => b.kind)).toEqual(["field", "field"]);
  });
});
