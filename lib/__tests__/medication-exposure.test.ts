import { describe, expect, it } from "vitest";
import { exposureCurve, isInconclusive, measuresAt, prepareMeds, reasonTexts, recordState } from "../medication-exposure";
import { addDays, clampDate, dateAtPct, type MedRow, positionPct } from "../medications";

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
    ["past the last contact", { stopped: false }, "2024-01-11", { started: true, active: null, days: null, cause: "ongoingPastContact" }],
    ["end unknown", { end: null }, "2024-01-01", { started: true, active: null, days: null, cause: "endUnknown" }],
    ["end before start", { end: "2023-06-01" }, "2024-01-05", { started: true, active: null, days: null, cause: "endBeforeStart" }],
    ["start unknown, ended", { start: null }, "2024-02-01", { started: true, active: false, days: null, cause: "startUnknown" }],
    ["start unknown, not ended yet", { start: null }, "2024-01-05", { started: null, active: null, cause: "startUnknown" }],
    ["undated current", { start: null, end: null }, "2024-01-05", { started: null, active: null, cause: "startUnknown" }],
    ["undated past", { start: null, end: null, sourceForm: PAST, durationDays: 30 }, "2024-01-05", { started: true, active: false, days: 30 }],
    ["undated past, no duration", { start: null, end: null, sourceForm: PAST }, "2024-01-05", { started: true, days: null, cause: "undatedNoDuration" }],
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
    expect(causes(ap([prn({ dosage: null, frequencyPerMonth: null })], "2024-01-10").cumulativePrescribed)).toEqual(["missingDose"]);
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
    expect(m.bzd.documented).toEqual({ days: 0, prescribed: null, taken: null, prescribedOnDay: null, takenOnDay: null, used: false });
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
    expect(ap([med({ compliance: null })], "2024-01-05").documented).toMatchObject({ prescribed: 50, taken: null, takenOnDay: null });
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
      const exact = { prescribed: e.cumulativePrescribed.value, taken: e.cumulativeTaken.value, documented: e.documented.prescribed };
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
