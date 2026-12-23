import { describe, expect, it } from "vitest";
import { parseChoices } from "../choices";
import { binKey, dayFromOffset, makeDateBins, periodStart, readDate } from "../date-bins";
import { analyse, isDateVariable, MISSING, NO_CONSENT, total, type ValueRow } from "../explore-analysis";
import { choiceGroups, makeGrouping, makeVariableLookup, NOT_RECORDED, rangeGroups, type Split } from "../explore-groups";
import { binIndex, makeBins } from "../stats";
import { addDays, daysBetween, studyDay } from "../medications";

const row = (subject: string, event: string, value: unknown, extra: Partial<ValueRow> = {}): ValueRow => ({
  subject,
  event,
  value,
  site: subject.slice(0, 2),
  network: "ProNET",
  ...extra,
});
const DATE = { name: "d", type: "text", validation: "date_ymd", choices: [] };
const group = (split: Split, all: ValueRow[], shown = all) => makeGrouping(split, all, shown);

describe("readDate", () => {
  it("reads stored timestamps, with or without a UTC offset", () => {
    expect(readDate("2024-02-29T00:00:00")).toEqual({ kind: "date", date: "2024-02-29" });
    expect(readDate("2024-02-29T00:00:00+00:00")).toEqual({ kind: "date", date: "2024-02-29" });
  });
  it("recognises missing-data codes", () => {
    expect(readDate("1903-03-03T00:00:00")).toEqual({ kind: "missing", code: "1903-03-03" });
    expect(readDate(-9)).toEqual({ kind: "missing", code: "-9" });
  });
  it("rejects impossible and absurd dates", () => {
    for (const v of ["2024-02-31", "2205-01-01", "2024-13-01", "soon", 12]) expect(readDate(v).kind).toBe("unreadable");
  });
});

describe("date bins", () => {
  it("starts weeks on Monday, and finds month, quarter and year starts", () => {
    expect(periodStart("2024-03-03", "week")).toBe("2024-02-26"); // a Sunday
    expect(periodStart("2024-03-04", "week")).toBe("2024-03-04");
    expect(periodStart("2024-02-29", "month")).toBe("2024-02-01");
    expect(periodStart("2024-12-31", "quarter")).toBe("2024-10-01");
    expect(periodStart("2024-12-31", "year")).toBe("2024-01-01");
  });
  it("keeps empty periods, across a year end", () => {
    const { bins } = makeDateBins(["2023-11-30", "2024-02-01"], "calendar", "month");
    expect(bins.map((b) => b.label)).toEqual(["Nov 2023", "Dec 2023", "Jan 2024", "Feb 2024"]);
    expect(makeDateBins(["2023-11-30", "2024-02-01"], "calendar", "quarter").bins.map((b) => b.label)).toEqual(["Q4 2023", "Q1 2024"]);
  });
  it("numbers study days like the medications tab: no day 0", () => {
    for (const d of ["2024-05-01", "2024-05-20", "2024-05-21", "2024-05-22", "2025-01-01"])
      expect(dayFromOffset(daysBetween("2024-05-21", d))).toBe(studyDay(d, "2024-05-21"));
  });
  it("starts a study-day bin at consent", () => {
    const { bins } = makeDateBins([-1, 0, 29, 30], "day", "30");
    expect(bins.map((b) => b.label)).toEqual(["Day −31 to −2", "Day 1 to 30", "Day 31 to 60"]);
  });
  it("chooses a unit, and widens one that gives too many bars", () => {
    expect(makeDateBins(["2024-01-01", "2024-03-01"], "calendar").unit).toBe("week");
    expect(makeDateBins(["2022-06-23", "2026-12-18"], "calendar").unit).toBe("month");
    expect(makeDateBins(["1950-01-01", "2024-01-01"], "calendar", "week").unit).toBe("year");
    expect(makeDateBins(["2022-06-23", "2026-12-18"], "calendar", "week").unit).toBe("week");
    expect(makeDateBins([], "calendar").bins).toEqual([]);
  });
  it("gives every date a bin, whatever the unit", () => {
    const dates = Array.from({ length: 900 }, (_, i) => addDays("2022-12-20", i));
    for (const unit of ["week", "month", "quarter", "year"] as const) {
      const made = makeDateBins(dates, "calendar", unit);
      const keys = new Set(made.bins.map((b) => b.key));
      expect(dates.every((d) => keys.has(binKey(d, made.unit)))).toBe(true);
    }
  });
});

describe("number bins", () => {
  it("covers the same number of integers with every bar", () => {
    const scores = Array.from({ length: 68 }, (_, i) => 24 + i);
    const bins = makeBins(scores);
    expect(bins[0].label).toBe("24–25");
    expect(new Set(bins.map((_, i) => scores.filter((v) => binIndex(bins, v) === i).length))).toEqual(new Set([2]));
  });
});

describe("grouping", () => {
  const rows = ["month_6_arm_1", "month_6_arm_2", "baseline_arm_1", "conversion_arm_1", "floating_forms_arm_1"].map((e, i) =>
    row(`AB${i}`, e, 1),
  );
  it("merges the arms of a visit, in visit order, and folds unscheduled visits", () => {
    const g = group("event", rows);
    expect(g.groups.map((x) => x.key)).toEqual(["baseline", "month_6", "other_visits"]);
    expect(g.keyOf(rows[1])).toBe("month_6");
    expect(g.keyOf(rows[3])).toBe("other_visits");
  });
  it("keeps a group's color when a filter removes others", () => {
    const all = group("event", rows);
    const some = group("event", rows, [rows[0]]);
    expect(some.groups[0].color).toBe(all.groups[1].color);
    const hc = group("cohort", rows, [rows[1]]);
    expect(hc.groups[0].color).toBe(group("cohort", rows).groups[1].color);
  });
  it("asks for a grid above 8 visits or sites", () => {
    const visits = Array.from({ length: 9 }, (_, i) => row("AB1", `month_${i + 1}_arm_1`, 1));
    expect(group("event", visits).tooMany).toBe(true);
    expect(group("event", visits.slice(1)).tooMany).toBe(false);
    const sites = Array.from({ length: 9 }, (_, i) => row("X", "baseline_arm_1", 1, { site: `S${i}` }));
    expect(group("site", sites).tooMany).toBe(true);
  });
  it("folds the smallest answers of a variable above 8", () => {
    const groups = Array.from({ length: 10 }, (_, i) => ({ key: String(i), label: `L${i}` }));
    const many = groups.flatMap((g, i) => Array.from({ length: i + 1 }, () => row("AB1", "baseline_arm_1", 1, { variable: g.key })));
    const g = makeGrouping("variable", many, many, { groups, ordered: false });
    expect(g.groups.map((x) => x.key)).toEqual(["3", "4", "5", "6", "7", "8", "9", "__other"]);
    expect(g.keyOf(many[0])).toBe("__other");
  });
});

describe("coloring by another variable", () => {
  it("prefers the same visit, and else a value recorded only once", () => {
    const lookup = makeVariableLookup([
      { subject: "A", event: "baseline_arm_1", value: "1" },
      { subject: "B", event: "baseline_arm_1", value: "1" },
      { subject: "B", event: "month_1_arm_1", value: "2" },
    ]);
    expect(lookup("A", "month_6_arm_1")).toBe("1");
    expect(lookup("B", "month_1_arm_1")).toBe("2");
    expect(lookup("B", "month_6_arm_1")).toBeUndefined();
    expect(lookup("C", "baseline_arm_1")).toBeUndefined();
  });
  it("groups choices, missing codes and answers that aren't in the dictionary", () => {
    const g = choiceGroups([1, 7, -9, undefined], parseChoices("1, Male | 2, Female", "radio"));
    expect(g.groups.map((x) => x.key)).toEqual(["1", "2", "7"]);
    expect([1, -9, undefined].map(g.keyOf)).toEqual(["1", NOT_RECORDED, NOT_RECORDED]);
  });
  it("splits numbers into ranges that cover all of them, without sentinels", () => {
    const g = rangeGroups([1, 2, 3, 4, 5, 6, 7, 8, 999]);
    expect(g.groups).toHaveLength(4);
    expect(g.keyOf(1)).toBe("r0");
    expect(g.keyOf(8)).toBe("r3");
    expect(g.keyOf(999)).toBe(NOT_RECORDED);
    expect(rangeGroups([0, 0, 0, 0]).groups).toHaveLength(1);
  });
});

describe("analyse", () => {
  const rows = [
    row("AB1", "baseline_arm_1", "2024-01-05T00:00:00"),
    row("AB1", "month_1_arm_1", "2024-03-09T00:00:00"),
    row("CD2", "baseline_arm_2", "2024-03-10T00:00:00+00:00"),
    row("CD2", "month_1_arm_2", "1903-03-03T00:00:00"),
    row("EF3", "baseline_arm_1", -9),
    row("GH4", "baseline_arm_1", "2024-03-31T00:00:00"),
  ];
  const consent = new Map([["AB1", "2024-01-05"], ["CD2", "2024-03-01"]]);

  it("counts dates per period and group, and reports what is not in the chart", () => {
    const { distribution: d, assignments } = analyse(DATE, rows, group("event", rows), { unit: "month" });
    if (d.kind !== "date") throw new Error(d.kind);
    expect(d.bins.map((b) => [b.key, b.counts])).toEqual([
      ["2024-01-01", { baseline: 1 }],
      ["2024-02-01", {}],
      ["2024-03-01", { month_1: 1, baseline: 2 }],
    ]);
    expect(d.missing).toEqual({ "1903-03-03": 1, "-9": 1 });
    expect(d.range).toEqual(["2024-01-05", "2024-03-31"]);
    expect(assignments[3].bars).toEqual([MISSING]);
  });

  it("puts dates on the study-day axis, with subjects without consent aside", () => {
    const { distribution: d, assignments } = analyse(DATE, rows, group("none", rows), { axis: "day", unit: "30", consent });
    if (d.kind !== "date") throw new Error(d.kind);
    expect(d.noConsent).toBe(1);
    expect(assignments[5].bars).toEqual([NO_CONSENT]);
    expect(d.stats!.All).toMatchObject({ n: 3, min: 1, max: 65 });
  });

  it("assigns to each bar as many records as it shows", () => {
    const choices = parseChoices("1, A | 2, B", "checkbox");
    const cases = [
      analyse(DATE, rows, group("event", rows), {}),
      analyse({ name: "x", type: "text", validation: "number", choices: [] }, Array.from({ length: 200 }, (_, i) => row(`AB${i}`, "baseline_arm_1", i % 7 ? i / 3 : 999)), group("none", rows)),
      analyse({ name: "c", type: "checkbox", validation: null, choices }, [row("AB1", "baseline_arm_1", { c___1: 1, c___2: 1, c____9: 0 }), row("AB2", "baseline_arm_1", { c___2: "1", c____9: 1 })], group("cohort", rows)),
    ];
    for (const { distribution: d, assignments } of cases) {
      const bars = d.kind === "categorical" ? d.categories.map((c) => ({ key: c.code, counts: c.counts })) : d.kind === "text" ? [] : d.bins;
      expect(bars.length).toBeGreaterThan(0);
      for (const b of bars) expect(assignments.filter((a) => a.bars.includes(b.key))).toHaveLength(total(b.counts));
    }
  });

  it("detects dates without a validation, but not times or choices", () => {
    expect(isDateVariable({ type: "text", validation: null }, ["2024-01-01T00:00:00"])).toBe(true);
    expect(isDateVariable({ type: "text", validation: "time" }, ["1900-01-01T10:00:00"])).toBe(false);
    expect(isDateVariable({ type: "text", validation: null }, ["a", "b"])).toBe(false);
  });
});
