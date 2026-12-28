import { describe, expect, it } from "vitest";
import {
  complianceRange,
  doseKey,
  doseLevels,
  hitPadding,
  mergeOrder,
  orderLanes,
  packLines,
  rowExtent,
  toLanes,
  toSections,
} from "../medication-lanes";
import { type MedRow, toTimelineRows } from "../medications";

const PAST = "past_pharmaceutical_treatment";
const med = (over: Partial<MedRow>): MedRow => ({
  sourceForm: "current_pharmaceutical_treatment_floating_med_125",
  medIdx: 1,
  medId: 130,
  medName: "lurasidone/Latuda",
  medClass: "ANTIPSYCHOTIC",
  indication: null,
  indicationComment: null,
  dosage: 40,
  use: 1,
  frequencyPerMonth: null,
  compliance: 90,
  start: "2024-01-11",
  end: "2024-01-31",
  stopped: true,
  durationDays: null,
  durationSource: null,
  startSource: null,
  ...over,
});
const rowsOf = (meds: MedRow[]) => toTimelineRows(meds, "2024-01-01", "2025-06-01").rows;
/** 100 days: 1 day = 1%. */
const w = { start: "2024-01-01", end: "2024-04-10" };
const linesOf = (meds: MedRow[]) => {
  const rows = rowsOf(meds);
  return packLines(
    rows.map((r) => ({ ...rowExtent(r, w), level: doseKey(r.med) })),
    doseLevels(rows),
  );
};

describe("toLanes", () => {
  const idx = (meds: MedRow[]) => toLanes(rowsOf(meds)).map((l) => l.rows.map((r) => r.med.medIdx));

  it("puts the records of one drug on one lane, in start order", () => {
    expect(
      idx([
        med({ medIdx: 1, dosage: 20, start: "2024-03-01", end: "2024-03-20" }),
        med({ medIdx: 2, medId: 200, start: "2024-02-01", end: "2024-02-10" }),
        med({ medIdx: 3 }),
      ]),
    ).toEqual([[3, 1], [2]]);
  });

  it("keeps special codes apart", () => {
    const special = { medClass: "SPECIAL CODE", medId: 777 };
    const past = { ...special, sourceForm: PAST };
    expect(
      idx([
        med({ medIdx: 1, ...special }),
        med({ medIdx: 2, ...special }),
        med({ medIdx: 3, ...past }),
        med({ medIdx: 4, ...past }),
      ]),
    ).toEqual([[1], [2], [3], [4]]);
  });

  it("keeps the records of a catch-all code apart: they can be different drugs", () => {
    const antihistamine = { medId: 525, medName: "antihistamines: Benadryl, Zyrtec", medClass: "ALLERGY/COLD" };
    expect(idx([med({ medIdx: 1, ...antihistamine }), med({ medIdx: 2, ...antihistamine, dosage: 10 })])).toEqual([[1], [2]]);
  });
});

describe("toSections", () => {
  const sections = (meds: MedRow[], merged: boolean) =>
    toSections(rowsOf(meds), merged).map((s) => [s.key, s.entries, s.lanes.map((l) => l.rows.map((r) => r.med.medIdx))]);
  const meds = [
    med({ medIdx: 1, dosage: 60 }),
    med({ medIdx: 2, medId: 200, start: "2023-06-01" }),
    med({ medIdx: 3, sourceForm: PAST, dosage: 40, start: "2023-03-01", end: "2023-03-20" }),
    med({ medIdx: 4, sourceForm: PAST, dosage: 20, start: "2023-01-01", end: "2023-01-20" }),
  ];

  it("keeps the past and current records of a drug apart, each grouped by drug", () => {
    expect(sections(meds, false)).toEqual([
      ["current", 2, [[2], [1]]],
      ["past", 2, [[4, 3]]],
    ]);
  });

  it("merges them into one lane per drug, in the order the drugs were first taken", () => {
    expect(sections(meds, true)).toEqual([["all", 4, [[4, 3, 1], [2]]]]);
  });

  describe("with selected classes", () => {
    const withSelected = (selected: string[], merged = false) =>
      toSections(rowsOf([...meds, antidepressant, benzodiazepine]), merged, selected).map((s) => [
        s.key,
        s.entries,
        s.lanes.map((l) => l.rows.map((r) => r.med.medIdx)),
      ]);
    // Starts first of all, although its class comes second.
    const antidepressant = med({ medIdx: 5, medId: 300, medClass: "ANTIDEPRESSANT", start: "2022-01-01" });
    const benzodiazepine = med({ medIdx: 6, medId: 400, medClass: "BENZODIAZEPINE", start: "2024-01-05" });

    it("puts them first, past and current merged, and leaves the rest where it was", () => {
      expect(withSelected(["antipsychotic"])).toEqual([
        ["selected", 4, [[4, 3, 1], [2]]],
        ["current", 2, [[5], [6]]],
      ]);
      expect(withSelected(["benzodiazepine"])).toEqual([
        ["selected", 1, [[6]]],
        ["current", 3, [[5], [2], [1]]],
        ["past", 2, [[4, 3]]],
      ]);
      expect(withSelected(["benzodiazepine"], true)).toEqual([
        ["selected", 1, [[6]]],
        ["all", 5, [[5], [4, 3, 1], [2]]],
      ]);
    });

    it("sorts several classes by start, not by class", () => {
      for (const selected of [
        ["antidepressant", "antipsychotic"],
        ["antipsychotic", "antidepressant"],
      ])
        expect(withSelected(selected)).toEqual([
          ["selected", 5, [[5], [4, 3, 1], [2]]],
          ["current", 1, [[6]]],
        ]);
    });

    it("leaves no other section when all are selected, and adds none for a class without records", () => {
      expect(withSelected(["antipsychotic", "antidepressant", "benzodiazepine"]).map(([key]) => key)).toEqual(["selected"]);
      expect(withSelected(["stimulant"])).toEqual(withSelected([]));
    });
  });

  it("leaves out an empty section", () => {
    expect(sections(meds.slice(0, 1), false)).toEqual([["current", 1, [[1]]]]);
    expect(sections([], true)).toEqual([]);
  });
});

describe("orderLanes", () => {
  const lanes = ["a", "b", "c", "d"].map((key) => ({ key, rows: [] }));
  const keys = (order: string[]) => orderLanes(lanes, order).map((l) => l.key);

  it("puts the lanes in the chosen order, the others after them as they were", () => {
    expect(keys([])).toEqual(["a", "b", "c", "d"]);
    expect(keys(["d", "b", "a", "c"])).toEqual(["d", "b", "a", "c"]);
    expect(keys(["d", "b"])).toEqual(["d", "b", "a", "c"]);
  });

  it("ignores lanes that aren't there", () => {
    expect(keys(["x", "c", "y"])).toEqual(["c", "a", "b", "d"]);
  });
});

describe("mergeOrder", () => {
  it("takes the new order when every lane is shown", () => {
    expect(mergeOrder([], ["b", "a"])).toEqual(["b", "a"]);
    expect(mergeOrder(["b", "a", "c"], ["c", "b", "a"])).toEqual(["c", "b", "a"]);
  });

  it("leaves lanes that aren't shown in their place", () => {
    expect(mergeOrder(["a", "x", "b", "y", "c"], ["c", "a", "b"])).toEqual(["c", "x", "a", "y", "b"]);
  });

  it("adds new lanes, and always gives the order that was dropped", () => {
    const next = mergeOrder(["a", "x", "b"], ["new", "b", "a"]);
    expect(next).toEqual(["new", "x", "b", "a"]);
    expect(next.filter((k) => k !== "x")).toEqual(["new", "b", "a"]);
  });
});

describe("rowExtent", () => {
  const extent = (over: Partial<MedRow>) => rowExtent(rowsOf([med(over)])[0], w);

  it("clips to the window", () => {
    expect(extent({})).toMatchObject({ left: 10, right: 30, clippedLeft: false, clippedRight: false, outside: null });
    expect(extent({ start: "2023-01-01" })).toMatchObject({ left: 0, right: 30, clippedLeft: true });
    expect(extent({ start: "2022-01-01", end: "2023-01-01" }).outside).toBe("before");
    expect(extent({ start: "2024-05-01", end: "2024-05-02" }).outside).toBe("after");
  });

  it("draws a short fade for an unknown end, but the rest of the window for a 777 / 888 record", () => {
    expect(extent({ end: null })).toMatchObject({ left: 10, right: 14 });
    expect(extent({ end: null, medClass: "SPECIAL CODE", medId: 888 })).toMatchObject({ left: 10, right: 100 });
  });
});

describe("packLines", () => {
  const later = { medIdx: 2, start: "2024-01-31", end: "2024-02-20" };

  it("keeps one dose on one line, also when it is resumed", () => {
    expect(linesOf([med({}), med(later)])).toEqual([0, 0]);
    expect(linesOf([med({}), med({ ...later, dosage: 20 }), med({ medIdx: 3, start: "2024-03-01", end: "2024-03-10" })])).toEqual(
      [0, 1, 0],
    );
  });

  it("gives each dose its own line, the highest on top, although a line is free", () => {
    expect(linesOf([med({}), med({ ...later, dosage: 20 })])).toEqual([0, 1]);
    expect(linesOf([med({}), med({ ...later, dosage: 60 })])).toEqual([1, 0]);
    expect(linesOf([med({ dosage: null }), med(later)])).toEqual([1, 0]);
  });

  it("stacks overlapping entries of one dose above the next dose", () => {
    expect(
      linesOf([med({}), med({ medIdx: 2, start: "2024-01-20", end: "2024-02-20" }), med({ ...later, medIdx: 3, dosage: 20 })]),
    ).toEqual([0, 1, 2]);
  });

  it("orders intermittent doses by their daily average", () => {
    const prn = (medIdx: number, dosage: number, frequencyPerMonth: number) => med({ medIdx, use: 2, dosage, frequencyPerMonth });
    expect(doseLevels(rowsOf([prn(1, 500, 6), prn(2, 500, 10), prn(3, 1000, 4)]))).toEqual([
      "500 mg × 10/mo",
      "1000 mg × 4/mo",
      "500 mg × 6/mo",
    ]);
  });
});

describe("complianceRange", () => {
  const range = (values: (number | null)[]) =>
    complianceRange(rowsOf(values.map((compliance, i) => med({ medIdx: i + 1, compliance }))));

  it("spans the known values, whatever their order", () => {
    expect(range([99, 75, 95])).toEqual({ min: 75, max: 99 });
    expect(range([90])).toEqual({ min: 90, max: 90 });
  });

  it("leaves out missing values and codes, but not 0", () => {
    expect(range([90, null, -9])).toEqual({ min: 90, max: 90 });
    expect(range([0, 50])).toEqual({ min: 0, max: 50 });
    expect(range([null, -3])).toBeNull();
  });
});

describe("hitPadding", () => {
  /** On a track of 1000 px: 1% = 10 px. */
  const pad = (boxes: [number, number][], i = 0, lines = boxes.map(() => 0)) => {
    const { left, right } = hitPadding(
      boxes.map(([left, right]) => ({ left, right })),
      lines,
      i,
      1000,
    );
    return { left: +left.toFixed(6), right: +right.toFixed(6) };
  };

  it("widens a short box evenly to 24 px, and leaves a long one", () => {
    expect(pad([[50, 50.4]])).toEqual({ left: 10, right: 10 });
    expect(pad([[50, 60]])).toEqual({ left: 0, right: 0 });
  });

  it("takes the rest from the other side at the edge of the track", () => {
    expect(pad([[0, 0.4]])).toEqual({ left: 0, right: 20 });
    expect(pad([[99.5, 100]])).toEqual({ left: 19, right: 0 });
  });

  it("shares a gap with the next box on its line, but not with other lines", () => {
    const boxes: [number, number][] = [
      [50, 50.5],
      [51.5, 52],
    ];
    expect(pad(boxes, 0)).toEqual({ left: 14, right: 5 });
    expect(pad(boxes, 1)).toEqual({ left: 5, right: 14 });
    expect(pad(boxes, 0, [0, 1])).toEqual({ left: 9.5, right: 9.5 });
  });

  it("never overlaps when boxes touch", () => {
    const touching: [number, number][] = [
      [10, 40],
      [40, 40.4],
      [40.4, 70],
    ];
    expect(pad(touching, 1)).toEqual({ left: 0, right: 0 });
  });
});
