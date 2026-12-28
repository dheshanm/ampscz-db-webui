import { describe, expect, it } from "vitest";
import { EXPOSURE_CLASSES } from "../medication-exposure";
import { rowExtent } from "../medication-lanes";
import {
  addDays,
  affectsDoseMeasures,
  ageText,
  clampRange,
  classFamily,
  cleanMedDate,
  countedFrom,
  fieldStates,
  formatDays,
  groupVisitsByDate,
  lastUpdates,
  matchesHighlight,
  medNameVariable,
  type MedRow,
  medStatus,
  MIN_VIEW_DAYS,
  moveRange,
  outsideWindow,
  placeChips,
  positionPct,
  resizeRange,
  rowGaps,
  indicationText,
  shortIndication,
  sortMedRows,
  spanDays,
  studyDay,
  noMedsPeriods,
  parseDate,
  periodText,
  takenDuring,
  type TimelineRow,
  timeTicks,
  timeWindow,
  toTimelineRows,
  visitContext,
  visitsSince,
} from "../medications";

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

describe("shortIndication", () => {
  it('prefers the comment, and says nothing for a bare "Other"', () => {
    expect(shortIndication(med({ indication: "Other", indicationComment: "Acne" }))).toBe("Acne");
    expect(shortIndication(med({ indication: "Sleep problems" }))).toBe("Sleep problems");
    expect(shortIndication(med({ indication: "Other" }))).toBeNull();
  });
});

describe("indicationText", () => {
  it("gives the choice with its comment, or the one that is filled in", () => {
    expect(indicationText(med({ indication: "Other", indicationComment: "Acne" }))).toBe("Other (Acne)");
    expect(indicationText(med({ indication: "Sleep problems", indicationComment: " " }))).toBe("Sleep problems");
    expect(indicationText(med({ indication: null, indicationComment: "Acne" }))).toBe("Acne");
    expect(indicationText(med({ indication: null, indicationComment: null }))).toBeNull();
  });
});

describe("medNameVariable", () => {
  it("names the entry's variable in each source form", () => {
    expect(medNameVariable(med({ medIdx: 4 }))).toBe("chrpharm_med4_name");
    // The second floating form continues the numbering.
    expect(medNameVariable(med({ medIdx: 26, sourceForm: "current_pharmaceutical_treatment_floating_med_2650" }))).toBe(
      "chrpharm_med26_name",
    );
    expect(medNameVariable(med({ medIdx: 2, sourceForm: "past_pharmaceutical_treatment" }))).toBe("chrpharm_med2_name_past");
  });
});

describe("cleanMedDate", () => {
  it("drops placeholder and missing-code years", () => {
    expect(cleanMedDate("1903-03-03")).toMatchObject({ date: null, reason: "missing-data code (−3)" });
    expect(cleanMedDate("1909-09-09")).toMatchObject({ date: null, reason: "missing-data code (−9)" });
    expect(cleanMedDate("1901-01-01")).toMatchObject({ date: null, raw: "1901-01-01" });
    expect(cleanMedDate("1900-03-03").date).toBeNull();
    expect(cleanMedDate("2024-05-01")).toEqual({ date: "2024-05-01" });
    expect(cleanMedDate(null)).toEqual({ date: null });
  });
});

describe("matchesHighlight", () => {
  const row = (over: Partial<MedRow>) => toTimelineRows([med(over)], null, "2025-06-01").rows[0];
  const noDose = row({ medClass: "ANTIPSYCHOTIC", compliance: 100 });
  const complete = row({ medClass: "ANTIPSYCHOTIC", dosage: 5, compliance: 100 });

  it("matches everything without a selection", () => {
    expect(matchesHighlight(complete, { gap: null, families: [] })).toBe(true);
  });

  it("restricts by gap, by class, and by both together", () => {
    expect(matchesHighlight(noDose, { gap: "dose", families: [] })).toBe(true);
    expect(matchesHighlight(complete, { gap: "dose", families: [] })).toBe(false);
    expect(matchesHighlight(complete, { gap: null, families: ["antipsychotic"] })).toBe(true);
    expect(matchesHighlight(complete, { gap: null, families: ["antidepressant"] })).toBe(false);
    expect(matchesHighlight(noDose, { gap: "dose", families: ["antipsychotic"] })).toBe(true);
    expect(matchesHighlight(complete, { gap: "dose", families: ["antipsychotic"] })).toBe(false);
    expect(matchesHighlight(noDose, { gap: "dose", families: ["antidepressant"] })).toBe(false);
  });

  it("matches any of several classes, and the gap as well", () => {
    const families = ["antidepressant", "antipsychotic"];
    expect(matchesHighlight(complete, { gap: null, families })).toBe(true);
    expect(matchesHighlight(row({ medClass: "ANTIDEPRESSANT" }), { gap: null, families })).toBe(true);
    expect(matchesHighlight(row({ medClass: "BENZODIAZEPINE" }), { gap: null, families })).toBe(false);
    expect(matchesHighlight(noDose, { gap: "dose", families })).toBe(true);
    expect(matchesHighlight(complete, { gap: "dose", families })).toBe(false);
  });

  it("goes by class family, as the legend does", () => {
    const benzodiazepine = { gap: null, families: ["benzodiazepine"] };
    expect(matchesHighlight(row({ medClass: "BENZODIAZEPINE" }), benzodiazepine)).toBe(true);
    expect(matchesHighlight(row({ medClass: "NONBENZO ANXIOLYTIC" }), benzodiazepine)).toBe(false);
  });
});

describe("missing fields", () => {
  it("tells known, missing and not-asked fields apart", () => {
    expect(fieldStates(med({ dosage: 20, compliance: 90 }))).toMatchObject({ dose: "known", compliance: "known", use: "known" });
    // 0 is an answer
    expect(fieldStates(med({ dosage: 0, compliance: 0 }))).toMatchObject({ dose: "known", compliance: "known" });
    expect(fieldStates(med({ dosage: null, compliance: -9 }))).toMatchObject({ dose: "missing", compliance: "missing" });
  });

  it("asks for compliance with daily use and for the frequency with intermittent use", () => {
    expect(fieldStates(med({ use: 1 }))).toMatchObject({ compliance: "missing", frequency: "notAsked" });
    expect(fieldStates(med({ use: 2 }))).toMatchObject({ compliance: "notAsked", frequency: "missing" });
    // a value is shown even where it shouldn't have been asked
    expect(fieldStates(med({ use: 2, compliance: 80 })).compliance).toBe("known");
    // use unknown: can't be excused as "not asked"
    expect(fieldStates(med({ use: null }))).toMatchObject({ use: "missing", compliance: "missing" });
  });

  it("lists the gaps of an entry", () => {
    const gaps = (over: Partial<MedRow>) => rowGaps(toTimelineRows([med(over)], null, "2025-06-01").rows[0]);
    expect(gaps({ dosage: 20, compliance: 100 })).toEqual([]);
    expect(gaps({ dosage: 20, compliance: 100, end: "1903-03-03" })).toEqual(["dates"]);
    expect(gaps({ use: null, start: null })).toEqual(["dose", "compliance", "dates", "use"]);
    expect(gaps({ use: 2, dosage: 20 })).toEqual(["frequency"]);
    expect(gaps({ use: 2, dosage: 20, frequencyPerMonth: 0 })).toEqual([]);
  });

  it("matters for the classes with dose measures only", () => {
    // Every class with an exposure card, or a gap that makes it NA would look harmless.
    for (const { medClass } of EXPOSURE_CLASSES)
      expect([medClass, affectsDoseMeasures(med({ medClass }))]).toEqual([medClass, true]);
    expect(affectsDoseMeasures(med({ medClass: "NONBENZO ANXIOLYTIC" }))).toBe(false);
    expect(affectsDoseMeasures(med({ medClass: "STIMULANT" }))).toBe(false);
  });
});

describe("last update", () => {
  const A = "current_pharmaceutical_treatment_floating_med_125";
  const B = "current_pharmaceutical_treatment_floating_med_2650";
  const PAST = "past_pharmaceutical_treatment";
  const today = "2025-06-01";

  it("takes the latest current form and keeps the past form apart", () => {
    const u = lastUpdates(
      [
        { sourceForm: PAST, date: "2025-05-30" },
        { sourceForm: B, date: "2024-03-01" },
        { sourceForm: A, date: "2025-01-10" },
      ],
      today,
    );
    expect(u).toMatchObject({ current: "2025-01-10", past: "2025-05-30" });
    expect(u.forms.map((f) => f.sourceForm)).toEqual([A, B, PAST]);
  });

  it("drops missing codes, the no-contact placeholder and future dates", () => {
    for (const date of [null, "-3", "-9", "1903-03-03", "2025-06-02"])
      expect(lastUpdates([{ sourceForm: A, date }], today).current).toBeNull();
    // still a placeholder once 2030 has passed
    expect(lastUpdates([{ sourceForm: A, date: "2030-01-01" }], "2031-01-01").current).toBeNull();
    expect(lastUpdates([], today)).toEqual({ current: null, past: null, forms: [] });
  });

  it("counts visits well after the update only", () => {
    const visits = ["2024-12-01", "2025-01-31", "2025-02-15", "2025-05-01", "2025-07-01"];
    expect(visitsSince(visits, "2025-01-10", today)).toBe(2);
  });

  it("words the age", () => {
    expect([0, 1, 45, 90, 449, 1111].map(ageText)).toEqual([
      "today",
      "1 day ago",
      "45 days ago",
      "3 months ago",
      "15 months ago",
      "3.0 years ago",
    ]);
  });
});

describe("visits", () => {
  // Event order is not always date order.
  const groups = groupVisitsByDate([
    { event: "Scr", date: "2024-01-01" },
    { event: "M9", date: "2024-10-20" },
    { event: "M7", date: "2024-09-01" },
    { event: "M8", date: "2024-09-01" },
  ]);
  const context = (date: string) => visitContext(groups, date, (g) => g.events.join(" · "));

  it("merges visits on one date and sorts by date", () => {
    expect(groups.map((g) => g.events)).toEqual([["Scr"], ["M7", "M8"], ["M9"]]);
  });

  it("places a date among the visits", () => {
    expect(context("2023-12-31")).toBe("before Scr");
    expect(context("2024-09-01")).toBe("at M7 · M8");
    expect(context("2024-05-01")).toBe("between Scr and M7 · M8");
    expect(context("2024-10-21")).toBe("after M9");
    expect(visitContext([], "2024-01-01", () => "")).toBeNull();
  });
});

describe("studyDay (DPdash convention)", () => {
  it("counts consent as day 1 with no day 0", () => {
    expect(studyDay("2024-01-10", "2024-01-10")).toBe(1);
    expect(studyDay("2024-01-11", "2024-01-10")).toBe(2);
    expect(studyDay("2024-01-09", "2024-01-10")).toBe(-2);
  });

  it("matches start_days_from_consent for real midnight-dated rows", () => {
    // [consent, start, stored start_days_from_consent] from forms_derived.medication_data
    const rows: [string, string, number][] = [
      ["2023-09-08", "2023-11-07", 61], // NC23705
      ["2024-10-01", "2024-04-04", -181], // TE55318
      ["2024-05-03", "2024-05-01", -3], // GW63683
      ["2023-09-29", "2007-08-30", -5875], // CM11781
      ["2023-07-27", "2023-08-01", 6], // LS56289
    ];
    for (const [consent, start, stored] of rows) expect(studyDay(start, consent)).toBe(stored);
  });
});

describe("classFamily", () => {
  it("maps every class in the table", () => {
    const classes = [
      "NO_MEDS",
      "ANTIDEPRESSANT",
      "VITAMIN/SUPPLEMENT",
      "STIMULANT",
      "ANTIPSYCHOTIC",
      "SPECIAL CODE",
      "OTHER",
      "ALLERGY/COLD",
      "BENZODIAZEPINE",
      "ANTIBIOTIC",
      "MOOD STABILIZER",
      "MISC. PSYCHOTROPIC",
      "NONBENZO ANXIOLYTIC",
      "NSAID/ANTIINFLAMMATORY",
      "UNCATEGORIZED",
      "STEROID",
      "DIET PILL",
    ];
    for (const c of classes) expect(classFamily(c).color).toMatch(/^var\(--viz-/);
    // Only benzodiazepines are in the benzodiazepine exposure, so gabapentin must not look like one.
    expect(classFamily("BENZODIAZEPINE").color).toBe("var(--viz-4)");
    expect(classFamily("NONBENZO ANXIOLYTIC").key).not.toBe(classFamily("BENZODIAZEPINE").key);
    expect(classFamily("NONBENZO ANXIOLYTIC").color).not.toBe(classFamily("BENZODIAZEPINE").color);
    expect(classFamily("ANTIPSYCHOTIC").color).toBe("var(--viz-1)");
    expect(classFamily("STEROID").key).toBe("other");
    expect(classFamily(null).key).toBe("other");
  });
});

describe("toTimelineRows", () => {
  const today = "2025-06-01";
  it('classifies row kinds and separates "no meds" answers', () => {
    const { rows, noMeds } = toTimelineRows(
      [
        med({ medIdx: 1 }),
        med({ medIdx: 2, stopped: false, end: "2025-01-01" }),
        med({ medIdx: 3, start: null }),
        med({ medIdx: 4, end: null, stopped: null }),
        med({
          medIdx: 5,
          start: "1901-01-01",
          end: "1903-03-03",
          durationDays: 90,
          durationSource: "lifetime_ap_exposure_screen",
        }),
        med({ medIdx: 6, medClass: "NO_MEDS", medName: "NO MEDS" }),
        med({ medIdx: 7, medClass: "SPECIAL CODE", medName: "NO INFORMATION", medId: 888, end: null, stopped: null }),
        med({ medIdx: 8, medClass: "SPECIAL CODE", medName: "NO INFORMATION", medId: 888, start: null, end: "1903-03-03" }),
      ],
      "2024-01-10",
      today,
    );
    expect(Object.fromEntries(rows.map((r) => [r.med.medIdx, r.kind]))).toEqual({
      1: "range",
      2: "ongoing",
      3: "openStart",
      4: "openEnd",
      5: "undated",
      7: "openEnd",
      8: "undated",
    });
    expect(noMeds).toHaveLength(1);
    expect(
      rows
        .filter((r) => r.family.key === "unknown")
        .map((r) => r.med.medIdx)
        .sort(),
    ).toEqual([7, 8]);
    expect(rows.find((r) => r.med.medIdx === 5)?.start.reason).toBe("placeholder date (1901)");
    expect(rows.find((r) => r.med.medIdx === 1)?.startDay).toBe(-10);
  });

  it("flags end-before-start and future end dates", () => {
    const { rows } = toTimelineRows(
      [med({ start: "2024-05-01", end: "2024-04-01" }), med({ medIdx: 2, end: "2026-01-01" })],
      "2024-01-10",
      today,
    );
    expect(rows[0].flags.concat(rows[1].flags)).toEqual(
      expect.arrayContaining(["End date is before start date", "End date is in the future"]),
    );
  });

  it("puts current entries before past ones, then by start date", () => {
    const { rows } = toTimelineRows(
      [
        med({ medIdx: 1, sourceForm: "past_pharmaceutical_treatment", start: "2010-01-01" }),
        med({ medIdx: 2, start: "2024-06-01" }),
        med({ medIdx: 3, start: "2024-02-01" }),
      ],
      "2024-01-10",
      today,
    );
    expect(rows.map((r) => r.med.medIdx)).toEqual([3, 2, 1]);
  });
});

describe("no meds", () => {
  const none = (over: Partial<MedRow>) => med({ medClass: "NO_MEDS", medName: "NO MEDS", medId: 999, dosage: null, ...over });
  const split = (meds: MedRow[]) => toTimelineRows(meds, "2024-01-10", "2025-06-01");

  it("merges the same period of several entries, and undated ones", () => {
    const { noMeds } = split([
      none({ medIdx: 18, start: "1903-03-03", end: "2023-01-31" }),
      none({ medIdx: 1, sourceForm: "past_pharmaceutical_treatment", start: null, end: "2023-01-31" }),
      none({ medIdx: 2, start: "1909-09-09", end: null, stopped: null }),
      none({ medIdx: 3, start: null, end: null, stopped: null }),
      none({ medIdx: 4, start: "2024-02-01", end: "2024-08-01", stopped: false }),
      none({ medIdx: 5, start: null, end: "2023-01-31", startSource: "from_start" }),
      none({ medIdx: 6, start: null, end: null, stopped: null, startSource: "from_start" }),
    ]);
    expect(noMedsPeriods(noMeds).map((p) => [periodText(p.rows[0]), p.rows.map((r) => r.med.medIdx).sort()])).toEqual([
      ["from the start until 2023-01-31", [5]],
      ["from the start, end unknown", [6]],
      ["until 2023-01-31", [1, 18]],
      ["since 2024-02-01, as of 2024-08-01", [4]],
      ["undated", [2, 3]],
    ]);
  });

  it("sorts and draws answers from the start before every date, unlike an unknown start", () => {
    const { noMeds, rows } = split([
      none({ medIdx: 1, start: null, end: "2023-01-31" }),
      none({ medIdx: 2, start: null, end: "2023-01-31", startSource: "from_start" }),
      med({ medIdx: 3, start: "1995-01-01" }),
    ]);
    const ids = (dir: "asc" | "desc") => sortMedRows([...rows, ...noMeds], "start", dir).map((r) => r.med.medIdx);
    expect(ids("asc")).toEqual([2, 3, 1]);
    expect(ids("desc")).toEqual([3, 2, 1]);

    const [fromStart, unknown] = noMeds;
    expect([fromStart.startUnknown, unknown.startUnknown]).toEqual([false, true]);
    const w = { start: "2020-01-01", end: "2025-01-01" };
    expect(rowExtent(fromStart, w)).toMatchObject({ left: 0, clippedLeft: true, outside: null });
    expect(rowExtent(unknown, w).left).toBeGreaterThan(0);
    // An answer that ended before the window stays a note.
    expect(rowExtent(fromStart, { start: "2024-01-01", end: "2025-01-01" }).outside).toBe("before");
  });

  it("never counts as a missing dose, nor as a class", () => {
    const [r] = split([none({})]).noMeds;
    expect(matchesHighlight(r, { gap: null, families: [] })).toBe(true);
    expect(matchesHighlight(r, { gap: "dose", families: [] })).toBe(false);
    expect(matchesHighlight(r, { gap: null, families: ["other"] })).toBe(false);
  });

  it("finds the medications taken in the period", () => {
    const during = (period: Partial<MedRow>) => {
      const { rows, noMeds } = split([
        none({ medIdx: 9, ...period }),
        med({ medIdx: 1, start: "2022-12-15", end: "2024-02-24" }),
        med({ medIdx: 2, start: "2023-02-01", end: "2025-01-09" }),
        med({ medIdx: 3, start: "2020-01-01", end: "2020-03-01" }),
        med({ medIdx: 4, start: null, end: "2023-06-01" }),
        med({ medIdx: 5, start: "2023-01-31", end: "2022-01-31" }),
      ]);
      return takenDuring(noMeds[0], rows)
        .map((r) => r.med.medIdx)
        .sort();
    };
    // With an unknown start, only its last day is known: 3 may have ended before.
    expect(during({ start: null, end: "2023-01-31" })).toEqual([1]);
    expect(during({ start: null, end: "2023-01-31", startSource: "from_start" })).toEqual([1, 3]);
    expect(during({ start: null, end: null, startSource: "from_start" })).toEqual([]);
    expect(during({ start: "2020-02-01", end: "2023-06-30" })).toEqual([1, 2, 3, 4]);
    expect(during({ start: "2025-01-10", end: null })).toEqual([]);
  });
});

describe("timeWindow / ticks", () => {
  const { rows } = toTimelineRows(
    [
      med({ medIdx: 1, sourceForm: "past_pharmaceutical_treatment", start: "1995-01-01", end: "2023-12-01" }),
      med({ medIdx: 2, start: "2024-02-01", end: "2024-09-01" }),
    ],
    "2024-01-10",
    "2025-06-01",
  );

  it("clips old starts in the study window but keeps them in full history", () => {
    const study = timeWindow(rows, "2024-01-10", ["2024-01-10", "2025-01-15"], false);
    expect(study.start).toBe("2023-12-27");
    expect(study.end >= "2025-01-15").toBe(true);
    const full = timeWindow(rows, "2024-01-10", [], true);
    expect(full.start < "1995-01-01").toBe(true);
    expect(positionPct("1995-01-01", study)).toBeLessThan(0);
  });

  it("starts the study window 14 days before consent for every subject", () => {
    const yearBefore = toTimelineRows([med({ start: "2023-01-15", end: "2024-09-01" })], "2024-01-10", "2025-06-01").rows;
    expect(timeWindow(yearBefore, "2024-01-10", [], false).start).toBe("2023-12-27");
    // a long follow-up must not widen the lead-in
    expect(timeWindow(rows, "2024-01-10", ["2028-01-15"], false).start).toBe("2023-12-27");
  });

  it("shows everything without a consent date", () => {
    expect(timeWindow(rows, null, [], false)).toEqual(timeWindow(rows, null, [], true));
    expect(timeWindow(rows, null, [], false).start < "1995-01-01").toBe(true);
  });

  it("scales tick spacing with the span", () => {
    const short = timeTicks({ start: "2024-01-15", end: "2024-12-20" });
    expect(short.length).toBeGreaterThanOrEqual(10);
    expect(short[0]).toEqual({ date: "2024-02-01", label: "Feb ’24" });
    const long = timeTicks({ start: "1994-06-01", end: "2025-06-01" });
    expect(long.length).toBeLessThan(10);
    expect(long.every((t) => /^\d{4}$/.test(t.label))).toBe(true);
  });

  it("takes a larger tick step when the labels don't fit", () => {
    const labels = (w: { start: string; end: string }, px?: number) => timeTicks(w, px).map((t) => t.label);
    const year = { start: "2024-01-01", end: "2024-12-31" };
    // January is at the edge, where its label would be cut off.
    expect(labels(year, 1000)).toHaveLength(11);
    expect(labels(year)).toHaveLength(12);
    expect(labels(year, 400)).toEqual(["Apr ’24", "Jul ’24", "Oct ’24"]);
    expect(labels(year, 150)).toEqual(["Jul ’24"]);
    // From about one per week to one per month.
    const twoMonths = { start: "2024-03-01", end: "2024-04-30" };
    expect(labels(twoMonths, 1000).slice(0, 2)).toEqual(["Mar 8", "Mar 15"]);
    expect(labels(twoMonths, 300)).toEqual(["Apr ’24"]);
    // Wide enough: the span alone decides.
    expect(timeTicks({ start: "1994-06-01", end: "2025-06-01" }, 2000)).toEqual(
      timeTicks({ start: "1994-06-01", end: "2025-06-01" }),
    );
  });
});

describe("view range", () => {
  const bounds = { start: "2020-01-01", end: "2024-12-31" };
  const range = { start: "2022-01-01", end: "2022-12-31" };

  it("clamps to the bounds and to the shortest view", () => {
    expect(clampRange(range, bounds)).toEqual(range);
    expect(clampRange({ start: "2010-01-01", end: "2030-01-01" }, bounds)).toEqual(bounds);
    expect(clampRange({ start: "2022-01-01", end: "2022-01-02" }, bounds)).toEqual({ start: "2022-01-01", end: "2022-01-15" });
    // Entirely outside, as for another subject
    expect(clampRange({ start: "2001-01-01", end: "2002-01-01" }, bounds)).toEqual({ start: "2020-01-01", end: "2020-01-15" });
    expect(clampRange({ start: "2031-01-01", end: "2032-01-01" }, bounds)).toEqual({ start: "2024-12-17", end: "2024-12-31" });
  });

  it("moves one end, not past the other one or the bounds", () => {
    expect(resizeRange(range, "start", "2021-05-01", bounds)).toEqual({ ...range, start: "2021-05-01" });
    expect(resizeRange(range, "start", "2023-05-01", bounds)).toEqual({ ...range, start: "2022-12-17" });
    expect(resizeRange(range, "end", "2021-05-01", bounds)).toEqual({ ...range, end: "2022-01-15" });
    expect(resizeRange(range, "end", "2031-01-01", bounds)).toEqual({ ...range, end: bounds.end });
  });

  it("shifts without changing the length", () => {
    expect(moveRange(range, 10, bounds)).toEqual({ start: "2022-01-11", end: "2023-01-10" });
    expect(moveRange(range, 9999, bounds)).toEqual({ start: "2024-01-02", end: "2024-12-31" });
    expect(moveRange(range, -9999, bounds)).toEqual({ start: "2020-01-01", end: "2020-12-30" });
    expect(moveRange(bounds, 10, bounds)).toEqual(bounds);
  });

  it("counts both ends, across leap days", () => {
    const days = (start: string, end: string) => formatDays(spanDays({ start, end }));
    expect(days("2024-02-28", "2024-02-28")).toBe("1 day");
    expect(days("2024-02-28", "2024-03-01")).toBe("3 days");
    expect(days("2020-01-01", "2024-12-31")).toBe("1,827 days");
  });

  it("counts from the chosen start, or else from the first known one", () => {
    const starts = (...dates: (string | null)[]) => dates.map((date) => ({ start: { date } }) as TimelineRow);
    const rows = starts("2022-05-01", null, "2021-03-04");
    expect(countedFrom(rows, "2022-01-01", "2023-01-01")).toBe("2022-01-01");
    expect(countedFrom(rows, null, "2023-01-01")).toBe("2021-03-04");
    // Nothing to count yet: an empty range on the date
    expect(countedFrom(rows, null, "2020-01-01")).toBe("2020-01-01");
    expect(countedFrom(starts(null), null, "2023-01-01")).toBeNull();
  });

  it("reads only complete dates that exist", () => {
    expect(["2024-02-29", " 2025-08-01 "].map(parseDate)).toEqual(["2024-02-29", "2025-08-01"]);
    for (const text of ["", "2025-08", "2025-8-1", "2025-02-29", "2025-13-01", "2025-00-10", "08/01/2025"])
      expect(parseDate(text)).toBeNull();
  });

  it("tells on which side a date lies", () => {
    expect(["2021-12-31", "2022-01-01", "2022-12-31", "2023-01-01"].map((d) => outsideWindow(d, range))).toEqual([
      "before",
      null,
      null,
      "after",
    ]);
  });

  it("has ticks within the month for a short view", () => {
    expect(timeTicks({ start: "2024-01-20", end: "2024-02-09" }).map((t) => t.label)).toEqual(["Jan 22", "Feb 1", "Feb 8"]);
    // The shortest view has at least one, wherever it is.
    for (let d = "2024-01-01"; d < "2024-03-05"; d = addDays(d, 1))
      expect(timeTicks({ start: d, end: addDays(d, MIN_VIEW_DAYS) }).length).toBeGreaterThan(0);
  });

  it("always has the study window inside the full history", () => {
    const { rows } = toTimelineRows([med({ start: "2024-01-05", end: "2024-01-12" })], "2024-01-10", "2025-06-01");
    const [study, full] = [false, true].map((f) => timeWindow(rows, "2024-01-10", [], f));
    expect(full.start <= study.start && full.end >= study.end).toBe(true);
  });
});

describe("placeChips", () => {
  const place = (start: number | null, end: number) =>
    placeChips(start === null ? null : { pct: start, width: 10 }, { pct: end, width: 12 });

  it("slides along with the position while there is room", () => {
    expect(place(null, 50)).toEqual({ start: null, end: { pct: 50, align: 0.5, span: [44, 56] } });
    expect(place(0, 100)).toEqual({
      start: { pct: 0, align: 0, span: [0, 10] },
      end: { pct: 100, align: 1, span: [88, 100] },
    });
  });

  it("puts close ones on either side of their lines", () => {
    expect(place(50, 52)).toEqual({
      start: { pct: 50, align: 1, span: [40, 50] },
      end: { pct: 52, align: 0, span: [52, 64] },
    });
  });

  it("pushes them inwards at the edges", () => {
    expect([place(0, 0), place(2, 5)].map((c) => [c.start!.span, c.end.span])).toEqual([
      [
        [0, 10],
        [10, 22],
      ],
      [
        [0, 10],
        [10, 22],
      ],
    ]);
    expect([place(100, 100), place(93, 96)].map((c) => [c.start!.span, c.end.span])).toEqual([
      [
        [78, 88],
        [88, 100],
      ],
      [
        [78, 88],
        [88, 100],
      ],
    ]);
  });

  it("never overlaps or leaves the track", () => {
    for (let a = 0; a <= 100; a += 0.5)
      for (let b = a; b <= 100; b += 0.5) {
        const { start, end } = place(a, b);
        expect(start!.span[0]).toBeGreaterThanOrEqual(-1e-9);
        expect(end.span[1]).toBeLessThanOrEqual(100 + 1e-9);
        expect(start!.span[1]).toBeLessThanOrEqual(end.span[0] + 1e-9);
      }
  });
});

describe("sortMedRows", () => {
  const { rows } = toTimelineRows(
    [
      med({ medIdx: 1, medName: "zoloft", dosage: 100, start: "2024-03-01" }),
      med({ medIdx: 2, medName: "Abilify", dosage: 2.5, start: null }),
      med({ medIdx: 3, medName: "lithium", dosage: 10, start: "2023-01-01" }),
      med({ medIdx: 4, medName: "Lithium", dosage: null, start: "2024-03-01" }),
    ],
    "2024-01-10",
    "2025-06-01",
  );
  const ids = (rs: typeof rows) => rs.map((r) => r.med.medIdx);

  it("keeps missing values last in both directions", () => {
    // Timeline (input) order is [3, 2, 4, 1]; 4 and 1 share a start date, so they keep that order.
    expect(ids(rows)).toEqual([3, 2, 4, 1]);
    expect(ids(sortMedRows(rows, "start", "asc"))).toEqual([3, 4, 1, 2]);
    expect(ids(sortMedRows(rows, "start", "desc"))).toEqual([4, 1, 3, 2]);
  });

  it("sorts doses numerically", () => {
    expect(ids(sortMedRows(rows, "dose", "asc"))).toEqual([2, 3, 1, 4]);
  });

  it("sorts by compliance, missing last", () => {
    const { rows: rs } = toTimelineRows(
      [med({ medIdx: 1, compliance: 90 }), med({ medIdx: 2 }), med({ medIdx: 3, compliance: 0 })],
      "2024-01-10",
      "2025-06-01",
    );
    expect(ids(sortMedRows(rs, "compliance", "asc"))).toEqual([3, 1, 2]);
    expect(ids(sortMedRows(rs, "compliance", "desc"))).toEqual([1, 3, 2]);
  });

  it("sorts by indication, missing last", () => {
    const { rows: rs } = toTimelineRows(
      [
        med({ medIdx: 1, indication: null, indicationComment: null }),
        med({ medIdx: 2, indication: "Sleep problems" }),
        med({ medIdx: 3, indication: "Other", indicationComment: "Acne" }),
      ],
      "2024-01-10",
      "2025-06-01",
    );
    expect(ids(sortMedRows(rs, "indication", "asc"))).toEqual([3, 2, 1]);
    expect(ids(sortMedRows(rs, "indication", "desc"))).toEqual([2, 3, 1]);
  });

  it("sorts names case-insensitively and keeps ties in input order", () => {
    expect(ids(sortMedRows(rows, "name", "asc"))).toEqual([2, 3, 4, 1]);
  });

  it("does not mutate the input", () => {
    const before = ids(rows);
    sortMedRows(rows, "dose", "desc");
    expect(ids(rows)).toEqual(before);
  });

  it("derives status labels", () => {
    expect(medStatus(rows.find((r) => r.med.medIdx === 2)!)).toBe("stopped");
  });
});
