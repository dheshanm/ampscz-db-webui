import { describe, expect, it } from "vitest";
import {
  type Contribution,
  dosePeriods,
  doseSteps,
  exposureCurve,
  firstUses,
  groupByDrug,
  isInconclusive,
  isReplaced,
  measuresAt,
  prepareMeds,
  reasonTexts,
  recordState,
  takenAsPrescribed,
} from "../medication-exposure";
import { addDays, clampDate, dateAtPct, daysBetween, formatPeriod, type MedRow, positionPct } from "../medications";

const PAST = "past_pharmaceutical_treatment";
/** Haloperidol: factor 1 in both tables, so mg = haloperidol-equivalent mg. */
const med = (over: Partial<MedRow> = {}): MedRow => ({
  sourceForm: "current_pharmaceutical_treatment_floating_med_125",
  medIdx: 1,
  medId: 122,
  medName: "haloperidol/Haldol",
  medClass: "ANTIPSYCHOTIC",
  indication: null,
  indicationComment: null,
  dosage: 10,
  use: 1,
  frequencyPerMonth: null,
  compliance: 50,
  start: "2024-01-01",
  end: "2024-01-10",
  stopped: true,
  durationDays: null,
  durationSource: null,
  startSource: null,
  ...over,
});
const strict = { undatedFrom: null };
const at = (meds: MedRow[], date: string, undatedFrom: string | null = null) =>
  measuresAt(prepareMeds(meds), date, { ageMonths: 240, date: "2024-01-01" }, { undatedFrom });
const ap = (meds: MedRow[], date: string, undatedFrom: string | null = null) => at(meds, date, undatedFrom).ap.standard;
const causes = (m: { reasons: { cause: string }[] }) => m.reasons.map((r) => r.cause);

describe("recordState", () => {
  it.each([
    ["before start", {}, "2023-12-31", { started: false, active: false }],
    ["on the start day", {}, "2024-01-01", { started: true, active: true, days: 1 }],
    ["on the last day taken", {}, "2024-01-10", { started: true, active: true, days: 10 }],
    ["after a stopped record", {}, "2024-01-11", { started: true, active: false, days: 10 }],
    [
      "past the last contact",
      { stopped: false },
      "2024-01-11",
      { started: true, active: null, days: null, cause: "ongoingPastContact" },
    ],
    ["end unknown", { end: null }, "2024-01-01", { started: true, active: null, days: null, cause: "endUnknown" }],
    [
      "end before start",
      { end: "2023-06-01" },
      "2024-01-05",
      { started: true, active: null, days: null, cause: "endBeforeStart" },
    ],
    ["start unknown, ended", { start: null }, "2024-02-01", { started: true, active: false, days: null, cause: "startUnknown" }],
    ["start unknown, not ended yet", { start: null }, "2024-01-05", { started: null, active: null, cause: "startUnknown" }],
    ["undated current", { start: null, end: null }, "2024-01-05", { started: null, active: null, cause: "startUnknown" }],
    [
      "undated past",
      { start: null, end: null, sourceForm: PAST, durationDays: 30 },
      "2024-01-05",
      { started: true, active: false, days: 30 },
    ],
    [
      "undated past, no duration",
      { start: null, end: null, sourceForm: PAST },
      "2024-01-05",
      { started: true, days: null, cause: "undatedNoDuration" },
    ],
  ])("%s", (_, over, date, expected) => {
    expect(recordState(med(over), date, strict)).toMatchObject(expected);
  });
});

describe("cumulative exposure", () => {
  it("grows with the date, then stays flat", () => {
    expect(ap([med()], "2023-12-31").cumulativePrescribed.value).toBe(0);
    expect(ap([med()], "2024-01-03").cumulativePrescribed.value).toBe(30);
    expect(ap([med()], "2024-01-03").cumulativeTaken.value).toBe(15);
    expect(ap([med()], "2025-01-01").cumulativePrescribed.value).toBe(100);
    expect(ap([med()], "2025-01-01").history.value).toBe("past");
  });

  it("lets a later record of the same drug supersede, then resumes the earlier one", () => {
    const e = ap([med(), med({ medIdx: 2, dosage: 20, start: "2024-01-04", end: "2024-01-05" })], "2024-01-10");
    expect(e.cumulativePrescribed.value).toBe(8 * 10 + 2 * 20);
    expect(e.days.value).toBe(10);
  });

  it("uses the latest record for the dose on an overlapping day", () => {
    const meds = [med(), med({ medIdx: 2, dosage: 20, start: "2024-01-04", end: "2024-01-05" })];
    expect(ap(meds, "2024-01-04").prescribedOnDay.value).toBe(20);
    expect(ap(meds, "2024-01-06").prescribedOnDay.value).toBe(10);
  });

  it("adds different drugs up but counts each day once", () => {
    // risperidone: 50 / 50 = 1 in the standard table, 1.01118 in Leucht
    const meds = [med(), med({ medIdx: 2, medId: 300, medName: "risperidone/Risperdal", dosage: 2 })];
    expect(ap(meds, "2024-01-10").cumulativePrescribed.value).toBe(120);
    expect(ap(meds, "2024-01-10").days.value).toBe(10);
    expect(at(meds, "2024-01-10").ap.leucht.cumulativePrescribed.value).toBeCloseTo(100 + 20 * 1.01118, 6);
  });

  it("converts benzodiazepines to diazepam mg by name", () => {
    const bzd = med({ medId: 1, medName: "Lorazepam/Ativan", medClass: "BENZODIAZEPINE", dosage: 1 });
    expect(at([bzd], "2024-01-02").bzd.cumulativePrescribed.value).toBe(20);
  });
});

describe("intermittent use", () => {
  /** 10 mg per intake, 3.04375 intakes a month = 0.1 a day: 1 mg a day on average. */
  const prn = (over: Partial<MedRow> = {}) => med({ use: 2, frequencyPerMonth: 3.04375, compliance: null, ...over });

  it("averages the dose per intake over the month, for prescribed and taken alike", () => {
    const e = ap([prn()], "2024-01-10");
    expect(e.cumulativePrescribed.value).toBeCloseTo(10, 9);
    expect(e.cumulativeTaken.value).toBeCloseTo(10, 9);
    expect(e.prescribedOnDay.value).toBeCloseTo(1, 9);
    expect(e.takenOnDay.value).toBeCloseTo(1, 9);
    // Days are the period of use, not the days with an intake.
    expect(e.days.value).toBe(10);
  });

  it("ignores a compliance entered by mistake: the frequency counts doses taken", () => {
    expect(ap([prn({ compliance: 50 })], "2024-01-10").cumulativeTaken.value).toBeCloseTo(10, 9);
  });

  it("counts frequency 0 as no dose, and a missing one as NA", () => {
    expect(ap([prn({ frequencyPerMonth: 0 })], "2024-01-10").cumulativePrescribed.value).toBe(0);
    for (const frequencyPerMonth of [null, -3]) {
      const e = ap([prn({ frequencyPerMonth })], "2024-01-10");
      expect([e.cumulativePrescribed.value, e.cumulativeTaken.value, e.days.value]).toEqual([null, null, 10]);
      expect(reasonTexts(e.cumulativeTaken.reasons)).toEqual(["haloperidol: frequency missing (intermittent use)"]);
    }
    expect(causes(ap([prn({ dosage: null, frequencyPerMonth: null })], "2024-01-10").cumulativePrescribed)).toEqual([
      "missingDose",
    ]);
  });

  it("ignores the frequency of daily use and of a missing use", () => {
    for (const use of [1, null])
      expect(ap([med({ use, frequencyPerMonth: 30 })], "2024-01-10").cumulativePrescribed.value).toBe(100);
  });

  it("follows a change from intermittent to daily use", () => {
    const clonazepam = { medId: 68, medName: "clonazepam/Klonopin", medClass: "BENZODIAZEPINE" }; // × 20
    const meds = [
      prn({ ...clonazepam, dosage: 0.25, frequencyPerMonth: 70 }),
      med({ ...clonazepam, medIdx: 2, dosage: 1, compliance: 100, start: "2024-01-11", end: "2024-01-20" }),
    ];
    expect(at(meds, "2024-01-10").bzd.prescribedOnDay.value).toBeCloseTo((0.25 * 70 * 20) / 30.4375, 9);
    const e = at(meds, "2024-01-20").bzd;
    expect(e.cumulativeTaken.value).toBeCloseTo((10 * 0.25 * 70 * 20) / 30.4375 + 10 * 20, 9);
    expect(e.cumulativeTaken.value).toBe(e.cumulativePrescribed.value);
  });
});

describe("missing data", () => {
  it("is NA past the last contact, and reports the documented part", () => {
    const e = ap([med({ stopped: false })], "2024-03-01");
    expect(e.cumulativePrescribed.value).toBeNull();
    expect(e.history.value).toBeNull();
    expect(causes(e.cumulativePrescribed)).toEqual(["ongoingPastContact"]);
    expect(e.documented).toEqual({ days: 10, prescribed: 100, taken: 50, prescribedOnDay: null, takenOnDay: null, used: true });
    expect(reasonTexts(e.cumulativePrescribed.reasons)).toEqual([
      "haloperidol: ongoing at last contact (2024-01-10), unknown after",
    ]);
  });

  it("documents only the first dose when the end is unusable", () => {
    expect(ap([med({ end: null })], "2024-03-01").documented).toMatchObject({ days: 1, prescribed: 10, taken: 5 });
    expect(ap([med({ end: "2023-01-01" })], "2024-03-01").documented.days).toBe(1);
  });

  it("missing compliance only affects the taken values", () => {
    const e = ap([med({ compliance: null })], "2024-01-05");
    expect(e.cumulativePrescribed.value).toBe(50);
    expect(e.cumulativeTaken.value).toBeNull();
    expect(causes(e.cumulativeTaken)).toEqual(["missingCompliance"]);
    expect(reasonTexts(e.cumulativeTaken.reasons)).toEqual(["haloperidol: compliance missing"]);
  });

  it("missing dose or equivalent leaves days known", () => {
    const noDose = ap([med({ dosage: null })], "2024-01-05");
    expect([noDose.cumulativePrescribed.value, noDose.days.value]).toEqual([null, 5]);
    expect(causes(noDose.cumulativePrescribed)).toEqual(["missingDose"]);
    // prochlorperazine is only in the Leucht table
    const only = at([med({ medId: 75, medName: "prochlorperazine/Compazine" })], "2024-01-05").ap;
    expect(causes(only.standard.cumulativePrescribed)).toEqual(["noEquivalent"]);
    expect(only.leucht.cumulativePrescribed.value).toBeCloseTo(50 * 0.09597, 6);
  });

  it("777 / 888 records make cumulative values NA from their start on", () => {
    const special = med({ medIdx: 2, medId: 777, medClass: "SPECIAL CODE", start: "2024-01-05", end: "2024-01-06" });
    expect(at([med(), special], "2024-01-04").ap.standard.cumulativePrescribed.value).toBe(40);
    const during = at([med(), special], "2024-01-05");
    expect(during.inconclusive).toBe(true);
    expect(during.current.ap.value).toBe(1);
    expect(during.current.ad.value).toBeNull();
    const after = at([med(), special], "2024-02-01");
    expect(after.inconclusive).toBe(false);
    expect(after.current.ad.value).toBe(0);
    expect(causes(after.ap.standard.cumulativePrescribed)).toEqual(["inconclusive"]);
  });

  it("keeps the known part, that day included, while an 888 record covers the date", () => {
    const special = med({ medIdx: 2, medId: 888, medClass: "SPECIAL CODE", start: "2024-01-03", end: null });
    const m = at([med(), special], "2024-01-05");
    const e = m.ap.standard;
    expect([e.cumulativePrescribed.value, e.prescribedOnDay.value, e.takenOnDay.value]).toEqual([null, null, null]);
    expect(e.documented).toEqual({ days: 5, prescribed: 50, taken: 25, prescribedOnDay: 10, takenOnDay: 5, used: true });
    expect(m.bzd.documented).toEqual({
      days: 0,
      prescribed: null,
      taken: null,
      prescribedOnDay: null,
      takenOnDay: null,
      used: false,
    });
  });

  it("takes the known dose of the day from the latest record of each drug", () => {
    const newer = med({ medIdx: 2, dosage: 20, start: "2024-01-04" });
    const noDose = med({ medIdx: 3, medId: 300, medName: "risperidone", dosage: null });
    const e = ap([med(), newer, noDose], "2024-01-05");
    expect(e.prescribedOnDay.value).toBeNull();
    expect(e.documented.prescribedOnDay).toBe(20);
  });

  it("separates an unknown known part (null) from a known 0", () => {
    expect(ap([med({ dosage: null })], "2024-01-05").documented).toMatchObject({ days: 5, prescribed: null, taken: null });
    expect(ap([med({ compliance: null })], "2024-01-05").documented).toMatchObject({
      prescribed: 50,
      taken: null,
      takenOnDay: null,
    });
    expect(ap([med({ compliance: 0 })], "2024-01-05").documented).toMatchObject({ taken: 0, takenOnDay: 0 });
  });

  it("only 777 / 888 are inconclusive", () => {
    expect([111, 777, 888, 999].filter((medId) => isInconclusive(med({ medId })))).toEqual([777, 888]);
  });

  it("undated past use is NA before undatedFrom and counted in full from then on", () => {
    const undated = med({ sourceForm: PAST, start: null, end: null, durationDays: 30 });
    expect(causes(ap([undated], "2023-12-31", "2024-01-01").cumulativePrescribed)).toEqual(["undatedEarlier"]);
    expect(ap([undated], "2023-12-31", "2024-01-01").documented.days).toBe(0);
    expect(ap([undated], "2024-01-01", "2024-01-01").cumulativePrescribed.value).toBe(300);
    expect(ap([undated], "2023-12-31", null).cumulativePrescribed.value).toBe(300);
  });
});

describe("selected range", () => {
  const within = (meds: MedRow[], from: string | null, date: string, undatedFrom: string | null = null) =>
    measuresAt(prepareMeds(meds), date, null, { undatedFrom, from }).ap.standard;
  /** Overlapping records of one drug, a second drug, and a gap. */
  const known = [
    med({ start: "2023-12-01", end: "2024-01-20" }),
    med({ medIdx: 2, dosage: 25, start: "2024-01-05", end: "2024-01-08" }),
    med({ medIdx: 3, medId: 300, medName: "risperidone", dosage: 3, start: "2024-01-07", end: "2024-02-02" }),
    med({ medIdx: 4, dosage: 5, start: "2024-02-10", end: "2024-02-15" }),
  ];

  it("is the difference of two totals for known records, on every day", () => {
    for (const from of ["2023-11-01", "2023-12-01", "2024-01-06", "2024-01-09", "2024-02-05"]) {
      const before = within(known, null, addDays(from, -1));
      for (let d = from; d <= "2024-02-20"; d = addDays(d, 1)) {
        const [e, total] = [within(known, from, d), within(known, null, d)];
        for (const k of ["cumulativePrescribed", "cumulativeTaken", "days"] as const)
          expect(e[k].value).toBeCloseTo(total[k].value! - before[k].value!, 6);
        // About the date itself, so the start doesn't matter.
        for (const k of ["prescribedOnDay", "takenOnDay", "history"] as const) expect(e[k]).toEqual(total[k]);
      }
    }
  });

  it("changes nothing from the first record on", () => {
    const meds = [...known, med({ medIdx: 5, medId: 201, medName: "olanzapine", start: "2024-02-01", stopped: false })];
    for (const date of ["2023-12-05", "2024-01-06", "2024-03-01"])
      expect(within(meds, "2023-12-01", date)).toEqual(within(meds, null, date));
  });

  it("leaves out what is missing before the range, but not what is missing in it", () => {
    const later = med({ medIdx: 9, start: "2024-03-01", end: "2024-03-10" });
    const cases = [
      med({ dosage: null }),
      med({ start: null }),
      med({ medId: 888, medClass: "SPECIAL CODE" }),
      med({ medId: 888, medClass: "SPECIAL CODE", start: null }),
    ];
    for (const m of cases) {
      expect(within([m, later], null, "2024-03-10").cumulativePrescribed.value).toBeNull();
      expect(within([m, later], "2024-01-11", "2024-03-10").cumulativePrescribed.value).toBe(100);
      expect(within([m, later], "2024-01-10", "2024-03-10").cumulativePrescribed.value).toBeNull();
    }
  });

  it("stays NA when a record from before the range may still be taken in it", () => {
    const from = "2024-02-01";
    expect(causes(within([med({ end: null })], from, "2024-03-01").days)).toEqual(["endUnknown"]);
    expect(causes(within([med({ stopped: false })], from, "2024-03-01").days)).toEqual(["ongoingPastContact"]);
    expect(causes(within([med({ start: null, stopped: false })], from, "2024-03-01").days)).toEqual(["startUnknown"]);
    // None of the known days are in the range.
    expect(within([med({ stopped: false })], from, "2024-03-01").documented).toMatchObject({
      days: 0,
      prescribed: null,
      used: true,
    });
  });

  it("counts undated past use by the position of the range to consent", () => {
    const meds = [med({ sourceForm: PAST, start: null, end: null, durationDays: 30 }), med({ medIdx: 2, start: "2024-01-01" })];
    const consent = "2023-06-01";
    expect(within(meds, null, "2024-01-10", consent).days.value).toBe(40);
    expect(within(meds, consent, "2024-01-10", consent).days.value).toBe(10);
    const early = within(meds, "2023-05-31", "2024-01-10", consent);
    expect(causes(early.cumulativePrescribed)).toEqual(["undatedBeforeRange"]);
    expect(early.documented).toMatchObject({ days: 10, prescribed: 100 });
    expect(causes(within(meds, "2024-01-01", "2024-01-10", null).days)).toEqual(["undatedBeforeRange"]);
    // History is not about the range.
    expect(within([meds[0]], consent, "2024-01-10", consent).history.value).toBe("past");
  });

  it("has contributions that add up, without records from before the range", () => {
    const e = within(known, "2024-01-21", "2024-02-20");
    expect(e.contributions.cumulative.map((c) => [c.med.medIdx, c.days])).toEqual([
      [3, 13],
      [4, 6],
    ]);
    expect(e.contributions.cumulative.some(isReplaced)).toBe(false);
    const sum = e.contributions.cumulative.reduce((n, c) => n + c.prescribed!, 0);
    expect(sum).toBeCloseTo(e.cumulativePrescribed.value!, 6);
  });

  it("has a curve that is exact on every day of the range", () => {
    const meds = [
      ...known,
      med({ medIdx: 5, sourceForm: PAST, start: null, end: null, durationDays: 12 }),
      med({ medIdx: 6, start: null, end: "2023-12-20" }),
      med({ medIdx: 7, medId: 201, medName: "olanzapine", start: "2024-02-16", end: "2024-02-18", stopped: false }),
    ];
    const w = { start: "2023-11-20", end: "2024-03-01" };
    const p = prepareMeds(meds);
    const seen = new Set<string>();
    for (const from of ["2023-12-10", "2023-12-28", "2024-01-06"]) {
      const opts = { undatedFrom: "2023-12-28", from };
      const points = exposureCurve(p, "ap", w, "standard", opts);
      expect(points.some((q) => q.date === from)).toBe(true);
      for (let d = from; d <= w.end; d = addDays(d, 1)) {
        const want = measuresAt(p, d, null, opts).ap.standard.cumulativePrescribed.value;
        const hi = points.find((q) => q.date >= d)!;
        const lo = points.findLast((q) => q.date <= d)!;
        const t = hi === lo ? 0 : positionPct(d, { start: lo.date, end: hi.date }) / 100;
        seen.add(want === null ? "NA" : "known");
        if (want === null) expect([lo.prescribed, hi.prescribed]).toEqual([null, null]);
        else expect(lo.prescribed! + (hi.prescribed! - lo.prescribed!) * t).toBeCloseTo(want, 6);
      }
    }
    expect([...seen].sort()).toEqual(["NA", "known"]);
  });
});

describe("contributions", () => {
  const risperidone = { medId: 300, medName: "risperidone/Risperdal", dosage: 2 };
  /** null = no known amount. */
  const sum = (cs: Contribution[], kind: "prescribed" | "taken") => {
    const known = cs.flatMap((c) => (c[kind] === null ? [] : [c[kind]]));
    return known.length > 0 ? known.reduce((a, b) => a + b, 0) : null;
  };

  it("adds up to the value shown, or to its known part when it is NA, on every day", () => {
    const meds = [
      med({ start: "2023-12-01", end: "2024-01-20" }),
      med({ medIdx: 2, dosage: 25, start: "2024-01-05", end: "2024-01-08" }),
      med({ medIdx: 3, ...risperidone, start: "2024-01-07", end: "2024-02-02", compliance: null }),
      med({ medIdx: 4, sourceForm: PAST, start: null, end: null, durationDays: 12 }),
      med({
        medIdx: 5,
        medId: 201,
        medName: "olanzapine",
        use: 2,
        frequencyPerMonth: 7,
        start: "2024-01-10",
        end: "2024-02-15",
        stopped: false,
      }),
      med({ medIdx: 6, medId: 235, medName: "quetiapine", dosage: null, start: "2024-01-25", end: "2024-01-30" }),
    ];
    const seen = { value: 0, na: 0 };
    for (let d = "2023-11-28"; d <= "2024-03-01"; d = addDays(d, 1)) {
      const m = at(meds, d, "2023-12-28");
      for (const e of [m.ap.standard, m.ap.leucht]) {
        const { cumulative, onDay } = e.contributions;
        const doc = e.documented;
        for (const [measure, known, cs, kind] of [
          [e.cumulativePrescribed, doc.prescribed, cumulative, "prescribed"],
          [e.cumulativeTaken, doc.taken, cumulative, "taken"],
          [e.prescribedOnDay, doc.prescribedOnDay, onDay, "prescribed"],
          [e.takenOnDay, doc.takenOnDay, onDay, "taken"],
        ] as const) {
          const total = sum(cs, kind);
          if (measure.value !== null) {
            seen.value++;
            expect(total ?? 0).toBeCloseTo(measure.value, 6);
          } else {
            seen.na++;
            if (known === null) expect(total).toBeNull();
            else expect(total).toBeCloseTo(known, 6);
          }
          const groups = groupByDrug(cs, kind);
          expect(groups.reduce((a, g) => a + (g.amount ?? 0), 0)).toBeCloseTo(total ?? 0, 6);
          for (const g of groups) {
            const rows = dosePeriods(g.records, kind);
            expect(rows.reduce((a, r) => a + r.days, 0)).toBe(g.days);
            expect(rows.reduce((a, r) => a + (r.amount ?? 0), 0)).toBeCloseTo(g.amount ?? 0, 6);
            const dated = rows.flatMap((r) => (r.period ? [r.period] : []));
            for (let i = 1; i < dated.length; i++) expect(dated[i].start > dated[i - 1].end).toBe(true);
          }
        }
      }
    }
    expect(seen.value).toBeGreaterThan(50);
    expect(seen.na).toBeGreaterThan(50);
  });

  it("splits a dose change of one drug into its records", () => {
    const e = ap([med(), med({ medIdx: 2, dosage: 20, start: "2024-01-04", end: "2024-01-05" })], "2024-01-10");
    const groups = groupByDrug(e.contributions.cumulative, "prescribed");
    expect(groups).toMatchObject([{ medId: 122, days: 10, amount: 120 }]);
    expect(groups[0].records).toMatchObject([
      { days: 8, prescribed: 80, taken: 40 },
      { days: 2, prescribed: 40, taken: 20 },
    ]);
    // The first record resumes after the second one.
    expect(dosePeriods(groups[0].records, "prescribed").map((r) => [r.period, r.days, r.amount])).toEqual([
      [{ start: "2024-01-01", end: "2024-01-03" }, 3, 30],
      [{ start: "2024-01-04", end: "2024-01-05" }, 2, 40],
      [{ start: "2024-01-06", end: "2024-01-10" }, 5, 50],
    ]);
  });

  it("turns overlapping records into a dose history", () => {
    const quetiapine = (medIdx: number, dosage: number, start: string, end: string) =>
      med({ medIdx, medId: 235, medName: "quetiapine/Seroquel", dosage, start, end });
    const meds = [
      quetiapine(1, 50, "2024-05-21", "2024-12-31"),
      quetiapine(2, 200, "2024-05-25", "2024-10-24"),
      quetiapine(3, 500, "2024-05-27", "2024-12-31"),
      quetiapine(4, 100, "2024-10-28", "2024-12-31"),
    ];
    const e = ap(meds, "2024-11-20");
    const rows = dosePeriods(e.contributions.cumulative, "prescribed");
    expect(rows.map((r) => [formatPeriod(r.period!), r.contribution.mgPerDay, r.days])).toEqual([
      ["2024-05-21 – 2024-05-24", 50, 4],
      ["2024-05-25 – 2024-05-26", 200, 2],
      ["2024-05-27 – 2024-10-27", 500, 154],
      ["2024-10-28 – 2024-11-20", 100, 24],
    ]);
    expect(e.cumulativePrescribed.value).toBeCloseTo(2133.33, 2);
    expect(e.days.value).toBe(daysBetween("2024-05-21", "2024-11-20") + 1);
  });

  it("gives undated use one row without dates, before the dated ones", () => {
    const e = ap([med(), med({ medIdx: 2, sourceForm: PAST, start: null, end: null, durationDays: 30 })], "2024-01-10");
    expect(dosePeriods(e.contributions.cumulative, "prescribed").map((r) => [r.period?.start, r.days])).toEqual([
      [undefined, 30],
      ["2024-01-01", 10],
    ]);
  });

  it("lists a fully replaced record with 0 days, without making an unknown amount 0", () => {
    const e = ap([med(), med({ medIdx: 2, dosage: null })], "2024-01-10");
    expect(e.contributions.cumulative.map((c) => c.days)).toEqual([0, 10]);
    expect(e.contributions.cumulative.map(isReplaced)).toEqual([true, false]);
    expect(dosePeriods(e.contributions.cumulative, "prescribed")).toHaveLength(1);
    expect(e.documented.prescribed).toBeNull();
    expect(groupByDrug(e.contributions.cumulative, "prescribed")[0].amount).toBeNull();
  });

  it("sorts drugs by amount, unknown last; their days can exceed the days taken", () => {
    const meds = [
      med({ dosage: null }),
      med({ medIdx: 2, ...risperidone }),
      med({ medIdx: 3, medId: 220, medName: "fluphenazine", dosage: 5 }),
    ];
    const e = ap(meds, "2024-01-10");
    expect(groupByDrug(e.contributions.cumulative, "prescribed").map((g) => g.medId)).toEqual([220, 300, 122]);
    expect(groupByDrug(e.contributions.cumulative, "days").map((g) => g.amount)).toEqual([10, 10, 10]);
    expect(e.days.value).toBe(10);
  });

  it("names what is missing", () => {
    const of = (over: Partial<MedRow>) => ap([med(over)], "2024-01-05").contributions.cumulative[0];
    expect(of({ dosage: null })).toMatchObject({ prescribed: null, prescribedCause: "missingDose", days: 5 });
    expect(of({ compliance: null })).toMatchObject({
      prescribed: 50,
      prescribedCause: null,
      taken: null,
      takenCause: "missingCompliance",
    });
    expect(of({ medId: 75 })).toMatchObject({ factor: null, prescribedCause: "noEquivalent" });
  });

  it("gives the average daily dose of intermittent use", () => {
    const [c] = ap([med({ use: 2, frequencyPerMonth: 3.04375, compliance: null })], "2024-01-10").contributions.cumulative;
    expect(c.mgPerDay).toBeCloseTo(1, 9);
    expect(c.taken).toBeCloseTo(10, 9);
  });
});

describe("antidepressant exposure (fluoxetine equivalents)", () => {
  /** Computed in the web UI only: the pipeline has no antidepressant dose columns. */
  const antidep = (over: Partial<MedRow> = {}): MedRow =>
    med({ medId: 433, medName: "sertraline/Zoloft", medClass: "ANTIDEPRESSANT", dosage: 50, compliance: 100, ...over });
  const ad = (meds: MedRow[], date: string) => at(meds, date).ad;

  it("converts to fluoxetine-equivalent mg", () => {
    // Hayasaka 2015: sertraline 98.5 mg = fluoxetine 40 mg. `mgPerDay` stays the drug's own dose;
    // the conversion is the factor, and `prescribed` is the equivalent mg over the 10 days.
    const [c] = ad([antidep()], "2024-01-10").contributions.cumulative;
    expect(c.mgPerDay).toBe(50);
    expect(c.factor).toBeCloseTo(40 / 98.5, 9);
    expect(c.prescribed).toBeCloseTo((50 * 40 * 10) / 98.5, 9);
  });

  it("matches the key on the generic name, not the brand", () => {
    const [c] = ad([antidep({ medName: "escitalopram oxalate/Lexapro", dosage: 18 })], "2024-01-10").contributions.cumulative;
    expect(c.factor).toBeCloseTo(40 / 18, 9);
  });

  it("is NA for a drug Hayasaka does not cover", () => {
    // duloxetine, desvenlafaxine and vortioxetine are the real gaps in the cohort: only
    // WHO-DDD-derived values exist for them and those are held pending review.
    const e = ad([antidep({ medName: "duloxetine/Cymbalta", dosage: 60 })], "2024-01-10");
    expect(e.cumulativePrescribed.value).toBeNull();
    expect(causes(e.cumulativePrescribed)).toEqual(["noEquivalent"]);
  });

  it("does not disturb the antipsychotic measures", () => {
    const both = at([med(), antidep()], "2024-01-10");
    expect(both.ap.standard.cumulativePrescribed.value).toBe(at([med()], "2024-01-10").ap.standard.cumulativePrescribed.value);
    expect(both.ad.cumulativePrescribed.value).not.toBeNull();
  });
});

describe("uses", () => {
  it("lists the started records, and the first ones across classes", () => {
    const meds = [
      med({ start: "2023-01-01", end: "2023-02-01" }),
      med({ medIdx: 2, medClass: "STIMULANT", medName: "x", start: "2023-01-01", end: "2024-03-01" }),
      med({ medIdx: 3, sourceForm: PAST, start: null, end: null, durationDays: 30 }),
      med({ medIdx: 4, start: "2025-01-01", end: "2025-02-01" }),
    ];
    const { uses } = at(meds, "2024-01-05");
    expect(uses.ap.map((u) => [u.med.medIdx, u.state.active, u.state.days])).toEqual([
      [3, false, 30],
      [1, false, 32],
    ]);
    expect(uses.stim.map((u) => u.state.active)).toEqual([true]);
    expect(firstUses(uses).map((u) => u.med.medIdx)).toEqual([1, 2]);
    expect(firstUses(at([], "2024-01-05").uses)).toEqual([]);
  });
});

describe("psychotropic history", () => {
  it("dates the first psychotropic from the age reference", () => {
    const m = at([med({ start: "2023-01-01", end: "2023-02-01" })], "2024-01-05");
    expect(m.everPsychotropic.value).toBe(1);
    expect(m.ageFirstPsychotropic.value).toBeCloseTo(20 - 365 / 365.25, 6);
  });

  it("separates never prescribed from unknown", () => {
    const none = at([], "2024-01-05");
    expect(none.everPsychotropic.value).toBe(0);
    expect(none.ap.standard.history.value).toBe("never");
    expect(causes(none.ageFirstPsychotropic)).toEqual(["neverPrescribed"]);
    expect(at([med({ start: null, end: null })], "2024-01-05").everPsychotropic.value).toBeNull();
  });
});

describe("exposureCurve", () => {
  it("interpolates to the exact value on every day of the window", () => {
    const meds = [
      med({ start: "2023-12-01", end: "2024-01-20" }),
      med({ medIdx: 2, dosage: 25, start: "2024-01-05", end: "2024-01-08" }),
      med({ medIdx: 3, medId: 300, medName: "risperidone", dosage: 3, start: "2024-01-07", end: "2024-02-02", compliance: null }),
      med({ medIdx: 4, sourceForm: PAST, start: null, end: null, durationDays: 12 }),
      med({ medIdx: 5, medId: 201, medName: "olanzapine", start: "2024-02-10", end: "2024-02-15", stopped: false }),
    ];
    const w = { start: "2023-12-20", end: "2024-03-01" };
    const opts = { undatedFrom: "2023-12-28" };
    const p = prepareMeds(meds);
    const points = exposureCurve(p, "ap", w, "standard", opts);
    let nas = 0;
    for (let d = w.start; d <= w.end; d = addDays(d, 1)) {
      const e = measuresAt(p, d, null, opts).ap.standard;
      const exact = {
        prescribed: e.cumulativePrescribed.value,
        taken: e.cumulativeTaken.value,
        documented: e.documented.prescribed,
      };
      const hi = points.find((q) => q.date >= d)!;
      const lo = points.findLast((q) => q.date <= d)!;
      const t = hi === lo ? 0 : positionPct(d, { start: lo.date, end: hi.date }) / 100;
      for (const k of ["prescribed", "taken", "documented"] as const) {
        const [a, b, want] = [lo[k], hi[k], exact[k]];
        if (want === null) {
          nas++;
          expect(a === null && b === null).toBe(true);
        } else expect(a! + (b! - a!) * t).toBeCloseTo(want, 6);
      }
    }
    expect(nas).toBeGreaterThan(0);
    expect(points.length).toBeLessThan(25);
  });

  it("holds the exact daily dose from each point to the next", () => {
    const meds = [
      med({ start: "2023-12-01", end: "2024-01-20" }),
      med({ medIdx: 2, dosage: 25, start: "2024-01-05", end: "2024-01-08" }),
      med({ medIdx: 3, medId: 300, medName: "risperidone", dosage: 3, start: "2024-01-07", end: "2024-02-02", compliance: null }),
      med({ medIdx: 4, sourceForm: PAST, start: null, end: null, durationDays: 12 }),
      med({ medIdx: 5, medId: 201, medName: "olanzapine", start: "2024-02-10", end: "2024-02-15", stopped: false }),
      med({ medIdx: 6, medId: 888, medClass: "SPECIAL CODE", start: "2024-01-10", end: "2024-01-12" }),
    ];
    const w = { start: "2023-12-20", end: "2024-03-01" };
    const opts = { undatedFrom: "2023-12-28" };
    const p = prepareMeds(meds);
    const points = exposureCurve(p, "ap", w, "standard", opts);
    const seen = new Set<string>();
    for (let d = w.start; d <= w.end; d = addDays(d, 1)) {
      const e = measuresAt(p, d, null, opts).ap.standard;
      const at = points.findLast((q) => q.date <= d)!;
      expect([d, at.prescribedOnDay, at.takenOnDay, at.documentedOnDay]).toEqual([
        d,
        e.prescribedOnDay.value,
        e.takenOnDay.value,
        e.documented.prescribedOnDay,
      ]);
      seen.add(at.prescribedOnDay === null ? "NA" : at.takenOnDay === null ? "taken NA" : "known");
    }
    expect([...seen].sort()).toEqual(["NA", "known", "taken NA"]);
  });

  it("follows the antidepressant measures too, with the known part beside a drug without an equivalent", () => {
    const ad = { medClass: "ANTIDEPRESSANT", medId: 290, medName: "sertraline/Zoloft", compliance: 100 };
    const meds = [
      med(), // an antipsychotic: must not count
      med({ ...ad, medIdx: 2, dosage: 50, start: "2024-01-05", end: "2024-01-14" }),
      med({ ...ad, medIdx: 3, dosage: 100, start: "2024-01-15", end: "2024-01-24", compliance: null }),
      med({ ...ad, medIdx: 4, medId: 450, medName: "duloxetine/Cymbalta", dosage: 60, start: "2024-01-20", end: "2024-01-30" }),
    ];
    const w = { start: "2024-01-01", end: "2024-02-05" };
    const p = prepareMeds(meds);
    const points = exposureCurve(p, "ad", w, "standard", strict);
    const seen = new Set<string>();
    for (let d = w.start; d <= w.end; d = addDays(d, 1)) {
      const e = measuresAt(p, d, null, strict).ad;
      const lo = points.findLast((q) => q.date <= d)!;
      const hi = points.find((q) => q.date >= d)!;
      expect([d, lo.prescribedOnDay, lo.takenOnDay, lo.documentedOnDay]).toEqual([
        d,
        e.prescribedOnDay.value,
        e.takenOnDay.value,
        e.documented.prescribedOnDay,
      ]);
      const t = hi === lo ? 0 : positionPct(d, { start: lo.date, end: hi.date }) / 100;
      for (const [a, b, want] of [
        [lo.prescribed, hi.prescribed, e.cumulativePrescribed.value],
        [lo.taken, hi.taken, e.cumulativeTaken.value],
        [lo.documented, hi.documented, e.documented.prescribed ?? 0],
      ]) {
        if (want === null) expect([d, a, b]).toEqual([d, null, null]);
        else expect(a! + (b! - a!) * t).toBeCloseTo(want, 6);
      }
      seen.add(e.prescribedOnDay.value === null ? "NA" : e.takenOnDay.value === null ? "taken NA" : "known");
    }
    expect([...seen].sort()).toEqual(["NA", "known", "taken NA"]);
    // 10 days of 50 mg and 10 of 100 mg sertraline stay as the known part once duloxetine makes the total NA.
    expect(points.at(-1)).toMatchObject({ prescribed: null, taken: null });
    expect(points.at(-1)!.documented).toBeCloseTo((1500 * 40) / 98.5, 6);
  });
});

describe("doseSteps", () => {
  const w = { start: "2023-12-20", end: "2024-03-01" };
  const stepsOf = (meds: MedRow[]) =>
    doseSteps(exposureCurve(prepareMeds(meds), "ap", w, "standard", strict)).map((s) => [s.start, s.end, s.prescribed, s.taken]);

  it("has one step per dose, the end day included", () => {
    expect(stepsOf([med(), med({ medIdx: 2, dosage: 4, start: "2024-01-11", end: "2024-01-20", compliance: 100 })])).toEqual([
      ["2023-12-20", "2024-01-01", 0, 0],
      ["2024-01-01", "2024-01-11", 10, 5],
      ["2024-01-11", "2024-01-21", 4, 4],
      ["2024-01-21", "2024-03-01", 0, 0],
    ]);
  });

  it("merges records that continue the same dose, but not when only the taken dose changes", () => {
    const next = { medIdx: 2, start: "2024-01-11", end: "2024-01-20" };
    expect(stepsOf([med(), med(next)])[1]).toEqual(["2024-01-01", "2024-01-21", 10, 5]);
    expect(stepsOf([med(), med({ ...next, compliance: null })]).slice(1, 3)).toEqual([
      ["2024-01-01", "2024-01-11", 10, 5],
      ["2024-01-11", "2024-01-21", 10, null],
    ]);
  });

  it("keeps a missing dose apart from 0", () => {
    expect(stepsOf([med({ dosage: null })])[1]).toEqual(["2024-01-01", "2024-01-11", null, null]);
  });
});

describe("takenAsPrescribed", () => {
  const w = { start: "2023-12-20", end: "2024-03-01" };
  const same = (over: Partial<MedRow>, format: (n: number) => string = String) => {
    const points = exposureCurve(prepareMeds([med(over)]), "ap", w, "standard", strict);
    return [takenAsPrescribed(points, "total", format), takenAsPrescribed(points, "day", format)];
  };

  it("compares the doses as they are shown", () => {
    expect(same({ compliance: 100 })).toEqual([true, true]);
    expect(same({ compliance: 50 })).toEqual([false, false]);
    expect(same({ compliance: 99 })).toEqual([false, false]);
    expect(same({ compliance: 99, dosage: 1 }, (n) => n.toFixed(0))).toEqual([true, true]);
  });

  it("is false for an unknown dose taken, and without any dose", () => {
    expect(same({ compliance: null })).toEqual([false, false]);
    expect(same({ start: "2025-01-01", end: "2025-02-01" })).toEqual([false, false]);
  });
});

describe("formatPeriod", () => {
  it.each([
    ["2024-05-21", "2024-05-24", "2024-05-21 – 2024-05-24"],
    ["2023-12-30", "2024-01-02", "2023-12-30 – 2024-01-02"],
    ["2024-02-29", "2024-02-29", "2024-02-29"],
  ])("%s to %s", (start, end, text) => expect(formatPeriod({ start, end })).toBe(text));
});

describe("slider positions", () => {
  const w = { start: "2024-01-01", end: "2024-12-31" };
  it("round-trips dates through the axis", () => {
    for (const d of ["2024-01-01", "2024-02-29", "2024-07-04", "2024-12-31"]) expect(dateAtPct(positionPct(d, w), w)).toBe(d);
  });
  it("clamps to the window", () => {
    expect([dateAtPct(-5, w), dateAtPct(130, w)]).toEqual([w.start, w.end]);
    expect(clampDate("2020-01-01", w)).toBe(w.start);
  });
});
