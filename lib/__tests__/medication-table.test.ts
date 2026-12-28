import { useTable } from "@tanstack/react-table";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { searchWords } from "../match-text";
import {
  cellTexts,
  type ColumnChoice,
  foundInHidden,
  matchesSearch,
  MED_COLUMNS,
  type MedColumnKey,
  medTableColumns,
  medTableFeatures,
  parseColumnChoice,
  visibleColumns,
} from "../medication-table";
import { type MedRow, type TimelineRow, toTimelineRows } from "../medications";

const med = (over: Partial<MedRow>): MedRow => ({
  sourceForm: "current_pharmaceutical_treatment_floating_med_125",
  medIdx: 1,
  medId: 20,
  medName: "amitriptyline",
  medClass: "ANTIDEPRESSANT",
  indication: null,
  indicationComment: null,
  dosage: null,
  use: 1,
  frequencyPerMonth: null,
  compliance: null,
  start: "2024-01-01",
  end: "2024-03-01",
  stopped: true,
  durationDays: null,
  durationSource: null,
  startSource: null,
  ...over,
});
const toRows = (meds: MedRow[]) => {
  const { rows, noMeds } = toTimelineRows(meds, "2024-01-10", "2025-06-01");
  return [...rows, ...noMeds];
};

/** med_idx in the order of the table, sorted as after clicks on a header. */
function sortedIds(data: TimelineRow[], id: MedColumnKey, dir: "asc" | "desc"): number[] {
  let ids: number[] = [];
  function Probe() {
    const table = useTable({
      features: medTableFeatures,
      columns: medTableColumns,
      data,
      initialState: { sorting: [{ id, desc: dir === "desc" }] },
    });
    ids = table.getRowModel().rows.map((r) => r.original.med.medIdx);
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  return ids;
}

describe("sorting the medication table", () => {
  const rows = toRows([
    med({ medIdx: 1, medName: "zoloft", dosage: 100, start: "2024-03-01" }),
    med({ medIdx: 2, medName: "Abilify", dosage: 2.5, start: null }),
    med({ medIdx: 3, medName: "lithium", dosage: 10, start: "2023-01-01" }),
    med({ medIdx: 4, medName: "Lithium", dosage: null, start: "2024-03-01" }),
  ]);

  it("keeps missing values last in both directions", () => {
    // Timeline (input) order is [3, 2, 4, 1]; 4 and 1 share a start date, so they keep that order.
    expect(rows.map((r) => r.med.medIdx)).toEqual([3, 2, 4, 1]);
    expect(sortedIds(rows, "start", "asc")).toEqual([3, 4, 1, 2]);
    expect(sortedIds(rows, "start", "desc")).toEqual([4, 1, 3, 2]);
  });

  it("sorts doses numerically", () => {
    expect(sortedIds(rows, "dose", "asc")).toEqual([2, 3, 1, 4]);
  });

  it("sorts by compliance, 0 before missing", () => {
    const rs = toRows([med({ medIdx: 1, compliance: 90 }), med({ medIdx: 2 }), med({ medIdx: 3, compliance: 0 })]);
    expect(sortedIds(rs, "compliance", "asc")).toEqual([3, 1, 2]);
    expect(sortedIds(rs, "compliance", "desc")).toEqual([1, 3, 2]);
  });

  it("sorts by indication, missing last", () => {
    const rs = toRows([
      med({ medIdx: 1 }),
      med({ medIdx: 2, indication: "Sleep problems" }),
      med({ medIdx: 3, indication: "Other", indicationComment: "Acne" }),
    ]);
    expect(sortedIds(rs, "indication", "asc")).toEqual([3, 2, 1]);
    expect(sortedIds(rs, "indication", "desc")).toEqual([2, 3, 1]);
  });

  it("sorts names case-insensitively and keeps ties in input order", () => {
    expect(sortedIds(rows, "name", "asc")).toEqual([2, 3, 4, 1]);
  });

  it("puts “no meds” answers from the start before every date, unlike an unknown start", () => {
    const none = (over: Partial<MedRow>) => med({ medId: 999, medName: "NO MEDS", medClass: "NO_MEDS", ...over });
    const rs = toRows([
      none({ medIdx: 1, start: null, end: "2023-01-31" }),
      none({ medIdx: 2, start: null, end: "2023-01-31", startSource: "from_start" }),
      med({ medIdx: 3, start: "1995-01-01" }),
    ]);
    expect(sortedIds(rs, "start", "asc")).toEqual([2, 3, 1]);
    expect(sortedIds(rs, "start", "desc")).toEqual([3, 2, 1]);
  });
});

describe("visibleColumns", () => {
  const all = Object.keys(MED_COLUMNS) as MedColumnKey[];
  const total = all.reduce((sum, k) => sum + MED_COLUMNS[k].width, 0);
  const hidden = (width: number, choice: ColumnChoice = {}) => {
    const shown = visibleColumns(width, choice);
    return all.filter((k) => !shown[k]).sort();
  };

  it("hides one column after the other as the width shrinks, never the name, dose and dates", () => {
    expect(hidden(total)).toEqual([]);
    expect(hidden(total - 1)).toEqual(["duration"]);
    expect(hidden(total - MED_COLUMNS.duration.width - 1)).toEqual(["duration", "status"]);
    expect(hidden(0)).toEqual(["class", "compliance", "duration", "indication", "status"]);
  });

  it("follows the choice of the user before the width", () => {
    expect(hidden(Infinity, { dose: false })).toEqual(["dose"]);
    expect(hidden(0, { duration: true })).not.toContain("duration");
    // Hiding a column makes room for the others.
    expect(hidden(total - 1, { class: false })).toEqual(["class"]);
  });

  it("always shows the name", () => {
    expect(hidden(Infinity, { name: false })).toEqual([]);
  });
});

describe("parseColumnChoice", () => {
  it("ignores what is not a choice", () => {
    expect(parseColumnChoice(null)).toEqual({});
    expect(parseColumnChoice("{oops")).toEqual({});
    expect(parseColumnChoice('"text"')).toEqual({});
    expect(parseColumnChoice('{"class":false,"status":true,"dose":"no","name":false,"gone":true}')).toEqual({
      class: false,
      status: true,
    });
  });
});

describe("search", () => {
  const [seroquel] = toRows([
    med({
      medName: "quetiapine/Seroquel",
      medClass: "ANTIPSYCHOTIC",
      indication: "Other",
      indicationComment: "Mood swing",
      dosage: 25,
      compliance: 95,
      start: "2024-01-20",
      stopped: false,
    }),
  ]);
  const texts = (r: TimelineRow) => cellTexts(r, "2024-01-10", {});
  const finds = (query: string, r = seroquel) => matchesSearch(Object.values(texts(r)), searchWords(query));

  it("needs every word, in any column", () => {
    expect(finds("sero")).toBe(true);
    expect(finds("MOOD antipsychotic 25 daily")).toBe(true);
    expect(finds("2024-01-20")).toBe(true);
    expect(finds("ongoing")).toBe(true);
    expect(finds("sero lithium")).toBe(false);
  });

  it("leaves out compliance, or its numbers would match a dose", () => {
    expect(finds("95")).toBe(false);
  });

  it("finds the frequency of intermittent use, and a missing use", () => {
    const [prn, unknown] = toRows([
      med({ medIdx: 1, dosage: 10, use: 2, frequencyPerMonth: 16 }),
      med({ medIdx: 2, dosage: 10, use: null }),
    ]);
    expect(finds("16/mo intermittent", prn)).toBe(true);
    expect(finds("missing", unknown)).toBe(true);
  });

  it("has no dose or indication for a “no meds” answer", () => {
    const [none] = toRows([med({ medId: 999, medName: "NO MEDS", medClass: "NO_MEDS" })]);
    expect(finds("daily", none)).toBe(false);
    expect(finds("no meds", none)).toBe(true);
  });

  it("tells when a word is only in a hidden column", () => {
    const inHidden = (query: string, choice: ColumnChoice) =>
      foundInHidden(seroquel, texts(seroquel), visibleColumns(Infinity, choice), searchWords(query));
    expect(inHidden("mood", {})).toBe(false);
    expect(inHidden("mood", { indication: false })).toBe(true);
    expect(inHidden("sero mood", { indication: false })).toBe(true);
    expect(inHidden("", { indication: false })).toBe(false);
    // Without the status, the end says "ongoing" in place of the study day.
    expect(inHidden("ongoing", { status: false })).toBe(false);
    expect(inHidden("52)", {})).toBe(false);
    expect(inHidden("52)", { status: false })).toBe(true);
  });
});
