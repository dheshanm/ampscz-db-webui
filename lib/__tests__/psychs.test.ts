import { describe, expect, it } from "vitest";
import type { RecordData } from "../record-values";
import {
  CRITERIA,
  FREQUENCIES,
  PSYCHS_FORMS,
  psychsVar,
  SCORES,
  SEVERITIES,
  symptomCodes,
  symptomName,
  SYMPTOMS,
  type Version,
  VERSIONS,
} from "../psychs/catalog";
import { evaluatePsychs, itemsOf, missingReason, partsOf, peakOf } from "../psychs/evaluate";
import { psychsHistory } from "../psychs/history";
import { longerPeak, summarizePsychs } from "../psychs/visit";

/** A visit with the same rating for all symptoms, and what differs: { "2d1": 5 }. */
function visit(version: Version, severity: number | null, more: Record<string, unknown> = {}): RecordData {
  const values: Record<string, unknown> = {};
  if (severity !== null) for (const { n } of SYMPTOMS) Object.assign(values, { [`${n}d1`]: severity, [`${n}d2`]: severity });
  return Object.fromEntries(Object.entries({ ...values, ...more }).map(([k, v]) => [psychsVar(version, k), v]));
}
const NONE = { ac1: 0, ac27: 0, ac28: 0, ac29: 0, ac30: 0 };

describe("catalog", () => {
  it("has 15 symptoms, each once in every score, and scales from 0 to 6", () => {
    expect(SYMPTOMS.map((s) => s.n)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    for (const s of Object.values(SCORES)) {
      expect(s.groups.flat().sort((a, b) => a - b)).toEqual(SYMPTOMS.map((x) => x.n));
      expect(s.max).toBe(s.groups.length * (s.timesFrequency ? 36 : 6));
    }
    expect([SEVERITIES.length, FREQUENCIES.length]).toEqual([7, 7]);
    for (const s of Object.values(SCORES)) if (s.parts) expect(s.parts.length).toBe(s.groups.length);
  });

  it("names symptoms by their number in the form", () => {
    expect([symptomName(2), symptomName(9), symptomName(15)]).toEqual([
      "P2 Suspiciousness",
      "P9 Auditory",
      "P15 Disorganized communication",
    ]);
    expect(SCORES.sips.groups.map(symptomCodes)).toEqual(["P1, P3–P6", "P2", "P7, P8", "P9–P14", "P15"]);
  });
});

describe("scores", () => {
  it("adds up the past month", () => {
    const r = evaluatePsychs(visit("followUp", 0, { "1d1": 4, "1d2": 3, "3d1": 5, "3d2": 2, "9d1": 3, "9d2": 6 }))!;
    // SIPS: P1 is the higher of symptoms 1 and 3. CAARMS: 4×3 + 5×2 + 3×6.
    expect(r.scores).toEqual({ psychs: 12, sips: 8, caarms: 40 });
    expect(partsOf(r.ratings, "sips")).toEqual([5, 0, 0, 3, 0]);
  });

  it("says which symptoms decide an item", () => {
    const of = (more: Record<string, unknown>, key: "sips" | "caarms") =>
      itemsOf(evaluatePsychs(visit("followUp", 0, more))!.ratings, key);
    // Equal ones both count; at 0 there is nothing to name.
    const ties = { "1d1": 4, "1d2": 1, "3d1": 4, "3d2": 6, "4d1": 2, "4d2": 6 };
    expect(of(ties, "sips").slice(0, 2)).toEqual([
      { value: 4, from: [1, 3] },
      { value: 0, from: [] },
    ]);
    // By severity × frequency it can be another symptom.
    expect(of(ties, "caarms").slice(0, 2)).toEqual([
      { value: 4, from: [1] },
      { value: 24, from: [3] },
    ]);
    // Only the item of the missing frequency has no value.
    expect(of({ ...ties, "9d1": 3, "9d2": null }, "caarms").map((i) => i.value)).toEqual([4, 24, null, 0]);
  });

  it("has no total without all ratings, instead of counting them as 0", () => {
    const r = evaluatePsychs(visit("followUp", 2, { "4d1": null }))!;
    expect(r).toMatchObject({ nRated: 14, scores: { psychs: null, sips: null, caarms: null } });
    expect(r.ratings[3].severity).toBeNull();
  });

  it("needs a frequency only for symptoms that are there", () => {
    expect(evaluatePsychs(visit("followUp", 0, { "4d2": -9 }))!.scores.caarms).toBe(0);
    expect(evaluatePsychs(visit("followUp", 2, { "4d2": -9 }))!.scores).toMatchObject({ psychs: 30, caarms: null });
  });
});

describe("ratings", () => {
  it.each([-3, -9, -99, "-9", "NaN", "", null, undefined])("takes %j for not rated", (v) => {
    expect(evaluatePsychs(visit("screening", null, { "1d1": v }))).toBeNull();
  });

  it("points out a peak that the past month doesn't show", () => {
    const { ratings } = evaluatePsychs(visit("followUp", 3, { "1c1": 5, "2c1": 3 }))!;
    expect(ratings.slice(0, 3).map(peakOf)).toEqual([5, null, null]);
  });

  it("reads each version by its own prefix", () => {
    for (const v of ["screening", "followUp", "followUpHc"] as const) expect(evaluatePsychs(visit(v, 1))!.version).toBe(v);
    expect(evaluatePsychs(visit("screening", 1, { "1a1": 6, "1b0": 4 }))!.ratings[0]).toMatchObject({
      lifetime: 6,
      pastYear: 4,
      sinceLast: null,
    });
  });
});

describe("status", () => {
  const status = (more: Record<string, unknown>) => evaluatePsychs(visit("followUp", 1, more))!.status;

  it("tells never met from not complete: the form leaves both blank", () => {
    expect(status({ ...NONE, ac31: 3, ac28: 1 })).toBe("persistence");
    expect(status(NONE)).toBe("never");
    expect(status({ ...NONE, ac31: "" })).toBe("never");
    expect(status({ ...NONE, ac30: null })).toBe("undetermined");
    expect(status({})).toBe("undetermined");
  });

  it("says when a psychosis was present", () => {
    const time = (more: Record<string, unknown>) => evaluatePsychs(visit("followUp", 1, { ac31: 1, ...more }))!.psychosis;
    expect(time({ ac1_conv: 1, ac1_curr: 1 })).toBe("first");
    expect(time({ ac1_conv: 0, ac1_curr: 1 })).toBe("sinceLast");
    expect(time({ ac1_conv: 0, ac1_curr: 0 })).toBe("earlier");
    expect(evaluatePsychs(visit("screening", 1, { ac31: 1 }))!.psychosis).toBeNull();
  });
});

describe("criteria", () => {
  const ZERO = Object.fromEntries(
    CRITERIA.flatMap((c) => [...c.fields, ...SYMPTOMS.flatMap((s) => (c.symptomFields ?? []).map((f) => `${s.n}${f}`))]).map(
      (name) => [name, 0],
    ),
  );
  const at = (version: Version, more: Record<string, unknown>) => evaluatePsychs(visit(version, 3, { ...ZERO, ...more }))!;
  const find = (version: Version, key: string, more: Record<string, unknown>) =>
    at(version, more).criteria.find((c) => c.key === key)!;

  it("has unique keys, and as many fields by symptom as overall", () => {
    expect(new Set(CRITERIA.map((c) => c.key)).size).toBe(CRITERIA.length);
    for (const c of CRITERIA) if (c.symptomFields) expect(c.symptomFields.length, c.key).toBe(c.fields.length);
  });

  it("reads the phase, with the symptoms that are in the same one", () => {
    expect(find("followUp", "apss", { ac16: 1, "1d23": 1, "9d23": 1, "2d28": 1 })).toEqual({
      key: "apss",
      state: "met",
      phase: "persistence",
      time: null,
      field: "chrpsychs_fu_ac16",
      symptoms: [1, 9],
    });
  });

  it("doesn't call a criterion not met once a psychosis is: the form sets it to 0 unseen", () => {
    expect(find("followUp", "apss", { ac1: 1 }).state).toBe("afterPsychosis");
    expect(find("followUp", "apss", {}).state).toBe("notMet");
    expect(find("followUp", "apss", { ac18: null }).state).toBe("undetermined");
    // By symptom, only the psychosis of that symptom counts.
    const { ratings } = at("followUp", { ac1: 1, "1c6": 1, "1c6a": 0, "2d22": 1, "2c6": 0, "3c6": 0 });
    expect(ratings.slice(0, 3).map((r) => r.apss.state)).toEqual(["afterPsychosis", "met", "notMet"]);
  });

  it("asks for the CAARMS groups at screening only", () => {
    expect(find("screening", "intensity", { ac4: 1, "2b19": 1 })).toMatchObject({ state: "met", phase: null, symptoms: [2] });
    expect(find("followUp", "intensity", {})).toMatchObject({ state: "notAsked", field: "chrpsychs_scr_ac4" });
  });

  it("names the symptoms of a psychosis: at this visit, or those of earlier ones", () => {
    const both = { ac31: 1, ac1: 1, "1c6": 1, "1c6a": 1, "2c6": 1, "2c6a": 0 };
    expect(find("followUp", "psychosis", { ...both, ac1_conv: 1, ac1_curr: 1 })).toMatchObject({ time: "first", symptoms: [1] });
    expect(find("followUp", "psychosis", { ...both, "1c6a": 0 })).toMatchObject({ time: "earlier", symptoms: [1, 2] });
    expect(
      at("followUp", both)
        .ratings.slice(0, 2)
        .map((r) => r.psychosis.time),
    ).toEqual(["sinceLast", "earlier"]);
    expect(at("screening", { "1a6": 1 }).ratings[0].psychosis).toMatchObject({ state: "met", time: null });
  });

  it("leaves a symptom open that had the syndrome, but is in none of its phases", () => {
    expect(at("followUp", { "1d17": 1 }).ratings[0].apss.state).toBe("undetermined");
    expect(at("followUp", { "1d17": 0 }).ratings[0].apss.state).toBe("notMet");
  });
});

describe("history", () => {
  const events = (values: Record<string, RecordData>) => psychsHistory(values).map((v) => v.event.replace("_arm_1", ""));

  it("shows planned visits without ratings as gaps, but none after the last rating", () => {
    const visits = psychsHistory({
      month_2_arm_1: visit("followUp", 1, { interview_date: "2024-03-01T00:00:00" }),
      screening_arm_1: visit("screening", 2),
      month_1_arm_1: { chrpsychs_fu_missing_fu: 1, chrpsychs_fu_missing_spec_fu: "M2" },
      month_3_arm_1: { chrpsychs_fu_missing_fu: 1 },
    });
    expect(visits.map((v) => [v.event, v.missing])).toEqual([
      ["screening_arm_1", null],
      ["baseline_arm_1", "No ratings recorded"],
      ["month_1_arm_1", "No show"],
      ["month_2_arm_1", null],
    ]);
    expect(visits[3].date).toBe("2024-03-01");
  });

  it("starts with the first rated visit", () => {
    expect(events({ month_2_arm_1: visit("followUp", 1), month_3_arm_1: visit("followUp", 1) })).toEqual(["month_2", "month_3"]);
  });

  it("puts a conversion visit where its date is, after a visit of the same day", () => {
    expect(
      events({
        month_1_arm_1: visit("followUp", 1, { interview_date: "2024-01-10" }),
        month_2_arm_1: visit("followUp", 1, { interview_date: "2024-02-10" }),
        month_3_arm_1: visit("followUp", 1, { interview_date: "2024-03-10" }),
        conversion_arm_1: visit("followUp", 6, { interview_date: "2024-02-10" }),
      }),
    ).toEqual(["month_1", "month_2", "conversion", "month_3"]);
  });

  it("follows the shorter schedule of healthy controls", () => {
    const visits = psychsHistory({ screening_arm_2: visit("screening", 0), month_12_arm_2: visit("followUpHc", 0) });
    expect(visits.map((v) => v.event)).toEqual(["screening_arm_2", "baseline_arm_2", "month_2_arm_2", "month_12_arm_2"]);
  });

  it("is empty without ratings", () => {
    expect(psychsHistory({ screening_arm_1: { chrpsychs_scr_missing: 1 } })).toEqual([]);
    expect(missingReason({ chrpsychs_fu_missing_fu: 1, chrpsychs_fu_missing_spec_fu: "M6" })).toBe(
      "Not needed after a recent screening",
    );
  });
});

describe("summary above the forms", () => {
  const values = {
    screening_arm_1: visit("screening", 3),
    month_1_arm_1: visit("followUp", 2),
    month_2_arm_1: { chrpsychs_fu_missing_fu: 1 },
    month_3_arm_1: visit("followUp", 1),
  };

  it("covers both forms, and compares with the last visit that has ratings", () => {
    const s = summarizePsychs(values, "month_3_arm_1", "psychs_p9ac32_fu")!;
    expect(s.otherForm).toBe("psychs_p1p8_fu");
    expect(s.earlier[0].event).toBe("month_1_arm_1");
    expect(s.result.scores.psychs).toBe(15);
    expect(summarizePsychs(values, "month_3_arm_1", "psychs_p1p8_fu")!.otherForm).toBe("psychs_p9ac32_fu");
  });

  it("has none without ratings, or for a form that wasn't used at the visit", () => {
    expect(summarizePsychs(values, "month_2_arm_1", "psychs_p1p8_fu")).toBeNull();
    expect(summarizePsychs(values, "month_6_arm_1", "psychs_p1p8_fu")).toBeNull();
    expect(summarizePsychs(values, "month_3_arm_1", "psychs_p1p8_fu_hc")).toBeNull();
  });

  it("can be compared with the previous visit, and with the first one if that is another", () => {
    const events = (event: string, form: string, more: Record<string, RecordData> = {}) =>
      summarizePsychs({ ...values, ...more }, event, form)!.earlier.map((v) => v.event);
    expect(events("screening_arm_1", "psychs_p1p8")).toEqual([]);
    expect(events("month_1_arm_1", "psychs_p1p8_fu")).toEqual(["screening_arm_1"]);
    expect(events("month_3_arm_1", "psychs_p1p8_fu")).toEqual(["month_1_arm_1", "screening_arm_1"]);
  });

  it("has the course of the totals, with gaps and visits without a total", () => {
    const { course } = summarizePsychs(
      { ...values, month_6_arm_1: visit("followUp", 2, { "4d1": null }) },
      "month_1_arm_1",
      "psychs_p9ac32_fu",
    )!;
    expect(course.map((v) => [v.event.replace("_arm_1", ""), v.form, v.scores?.psychs ?? null, v.nRated])).toEqual([
      ["screening", "psychs_p9ac32", 45, 15],
      ["baseline", null, null, 0],
      ["month_1", "psychs_p9ac32_fu", 30, 15],
      ["month_2", null, null, 0],
      ["month_3", "psychs_p9ac32_fu", 15, 15],
      ["month_6", "psychs_p9ac32_fu", null, 14],
    ]);
  });

  it("points out a longer time frame only if it was higher", () => {
    const of = (version: Version, more: Record<string, unknown>) =>
      longerPeak(evaluatePsychs(visit(version, 3, more))!.ratings[0]);
    expect(of("followUp", { "1c1": 5 })).toBe(5);
    expect(of("followUp", { "1c1": 3 })).toBeNull();
    expect(of("screening", { "1a1": 6 })).toBe(6);
  });

  it("knows all of the forms", () => {
    expect(Object.values(VERSIONS).flatMap((v) => v.forms)).toEqual([...PSYCHS_FORMS]);
  });
});
