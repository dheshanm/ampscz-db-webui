/**
 * The PSYCHS (Positive SYmptoms and Diagnostic Criteria for the CAARMS Harmonized with the SIPS) as data: its
 * symptoms, time frames, scores and statuses. Rules in words: docs/psychs-definitions.md.
 *
 * It is one interview over two forms, in three versions that only differ in the prefix of their variables.
 */

export const PSYCHS_FORMS = [
  "psychs_p1p8",
  "psychs_p9ac32",
  "psychs_p1p8_fu",
  "psychs_p9ac32_fu",
  "psychs_p1p8_fu_hc",
  "psychs_p9ac32_fu_hc",
] as const;
export type PsychsForm = (typeof PSYCHS_FORMS)[number];

export const isPsychsForm = (form: string): form is PsychsForm => (PSYCHS_FORMS as readonly string[]).includes(form);

export type Version = "screening" | "followUp" | "followUpHc";

export interface VersionInfo {
  prefix: string;
  /** The form of symptoms 1–8, and the one of symptoms 9–15 and the overall criteria. */
  forms: readonly [PsychsForm, PsychsForm];
  /** Marks the first form as missing, and says why. */
  missing: { missing: string; spec: string };
}

export const VERSIONS: Record<Version, VersionInfo> = {
  screening: {
    prefix: "chrpsychs_scr_",
    forms: ["psychs_p1p8", "psychs_p9ac32"],
    missing: { missing: "chrpsychs_scr_missing", spec: "chrpsychs_scr_missing_spec" },
  },
  followUp: {
    prefix: "chrpsychs_fu_",
    forms: ["psychs_p1p8_fu", "psychs_p9ac32_fu"],
    missing: { missing: "chrpsychs_fu_missing_fu", spec: "chrpsychs_fu_missing_spec_fu" },
  },
  followUpHc: {
    prefix: "hcpsychs_fu_",
    forms: ["psychs_p1p8_fu_hc", "psychs_p9ac32_fu_hc"],
    missing: { missing: "hcpsychs_fu_missing_fu", spec: "hcpsychs_fu_missing_spec_fu" },
  },
};

/** Full name of a variable: ("followUp", "1d1") → "chrpsychs_fu_1d1". */
export const psychsVar = (version: Version, name: string) => VERSIONS[version].prefix + name;

/* ---------------------------------------------------------------- symptoms */

export type SymptomGroup = "ideas" | "perception" | "communication";

export const SYMPTOM_GROUPS: Record<SymptomGroup, string> = {
  ideas: "Unusual ideas",
  perception: "Perceptual abnormalities",
  communication: "Communication",
};

export interface Symptom {
  /** 1–15, as in the names of its variables. */
  n: number;
  label: string;
  group: SymptomGroup;
}

const symptoms = (group: SymptomGroup, from: number, labels: string[]): Symptom[] =>
  labels.map((label, i) => ({ n: from + i, label, group }));

export const SYMPTOMS: Symptom[] = [
  ...symptoms("ideas", 1, [
    "Unusual thoughts",
    "Suspiciousness",
    "Somatic ideas",
    "Ideas of guilt",
    "Jealous ideas",
    "Religious ideas",
    "Erotomanic ideas",
    "Grandiosity",
  ]),
  ...symptoms("perception", 9, ["Auditory", "Visual", "Olfactory", "Gustatory", "Tactile", "Somatic"]),
  ...symptoms("communication", 15, ["Disorganized communication"]),
];

/** The form in which a symptom is rated. */
export const formOfSymptom = (version: Version, n: number) => VERSIONS[version].forms[n <= 8 ? 0 : 1];

/** The form with the overall criteria. */
export const formOfCriteria = (version: Version) => VERSIONS[version].forms[1];

/** Severity and intensity, 0–6. */
export const SEVERITIES = [
  "Absent",
  "Questionable",
  "Mild",
  "Moderate",
  "Marked",
  "Severe but not psychotic",
  "Psychotic and very severe",
] as const;

/** From here to 5: the range of attenuated symptoms. */
export const ATTENUATED = 3;
/** Psychotic intensity. */
export const PSYCHOTIC = 6;

/** Frequency over the past month, 0–6. */
export const FREQUENCIES = [
  "Absent",
  "One day a month to two days a week, less than one minute a day",
  "One day a month to two days a week, one minute to one hour a day",
  "One day a month to two days a week for one hour or more a day, or 3–6 days a week for less than one hour a day",
  "3–6 days a week for one hour or more a day, or daily for less than one hour a day",
  "Daily for one hour or more a day, or several times a day",
  "Continuous",
] as const;

/* ------------------------------------------------------------------ scores */

export const SCORE_KEYS = ["psychs", "sips", "caarms"] as const;
export type ScoreKey = (typeof SCORE_KEYS)[number];

export interface Score {
  label: string;
  max: number;
  /** How it is made, for the tooltip. */
  text: string;
  /** The highest value of each group of symptoms is added up. */
  groups: number[][];
  /** Severity × frequency instead of severity. */
  timesFrequency?: boolean;
}

/** Of the past month. The groups are those behind forms_derived.calculated_outcomes (checked by psychs.db.test.ts). */
export const SCORES: Record<ScoreKey, Score> = {
  psychs: {
    label: "PSYCHS total",
    max: 90,
    text: "Sum of the severities of all 15 symptoms",
    groups: SYMPTOMS.map((s) => [s.n]),
  },
  sips: {
    label: "SIPS total",
    max: 30,
    text: "Sum of the severities of the SIPS items P1–P5; each is the highest of its symptoms",
    groups: [[1, 3, 4, 5, 6], [2], [7, 8], [9, 10, 11, 12, 13, 14], [15]],
  },
  caarms: {
    label: "CAARMS total",
    max: 144,
    text: "Sum of severity × frequency of the four CAARMS items; each is the highest of its symptoms",
    groups: [[1], [2, 3, 4, 5, 6, 7, 8], [9, 10, 11, 12, 13, 14], [15]],
    timesFrequency: true,
  },
};

/* ------------------------------------------------------------------ status */

export const STATUSES = [
  "psychosis",
  "progression",
  "persistence",
  "partialRemission",
  "fullRemission",
  "never",
  "undetermined",
] as const;
export type Status = (typeof STATUSES)[number];

/** Codes of AC.31. If it is blank, the visit is "never" or "undetermined" (see statusOf). */
export const STATUS_CODES: Record<string, Status> = {
  "1": "psychosis",
  "2": "progression",
  "3": "persistence",
  "4": "partialRemission",
  "5": "fullRemission",
};

export const STATUS_LABELS: Record<Status, string> = {
  psychosis: "Psychosis",
  progression: "Progression",
  persistence: "Persistence",
  partialRemission: "Partial remission",
  fullRemission: "Full remission",
  never: "Never CHR",
  undetermined: "Not determined",
};

export const STATUS_TEXTS: Record<Status, string> = {
  psychosis: "Criteria for a CAARMS/SIPS psychosis are met, at this visit or an earlier one",
  progression: "Clinical high risk (CHR), current progression",
  persistence: "Clinical high risk (CHR), current persistence",
  partialRemission: "Clinical high risk (CHR), in partial remission",
  fullRemission: "Clinical high risk (CHR), in full remission",
  never: "No CHR syndrome of the SIPS so far, and no psychosis",
  undetermined: "The form is not complete enough for a status",
};

/** What has to be 0 for "never": psychosis and the four CHR statuses. */
export const CRITERIA_OF_STATUS = ["ac1", "ac27", "ac28", "ac29", "ac30"] as const;

/* ---------------------------------------------------------------- criteria */

/** How a CHR syndrome is doing. In the order of the variables that say so. */
export const PHASES = ["progression", "persistence", "partialRemission", "fullRemission"] as const satisfies Status[];
export type Phase = (typeof PHASES)[number];

/** For the syndromes that rest on symptoms (APSS and BIPS). GRD goes by functioning instead. */
export const PHASE_TEXTS: Record<Phase, string> = {
  progression: "Present in the past month, and began or worsened recently (APSS: past year, BIPS: past three months)",
  persistence: "Present in the past month, but did not begin or worsen recently",
  partialRemission: "Below the range for six months at most, too rare, or for now better explained by another disorder",
  fullRemission: "Below the range, or better explained by another disorder, for more than six months",
};

export type CriterionGroup = "psychosis" | "sips" | "dsm5" | "caarms";

export const CRITERION_GROUPS: Record<CriterionGroup, string> = {
  psychosis: "Psychosis",
  sips: "SIPS syndromes",
  dsm5: "DSM-5",
  caarms: "CAARMS, asked at screening only",
};

export interface CriterionInfo {
  key: string;
  label: string;
  group: CriterionGroup;
  /** What it means, for the tooltip. */
  text: string;
  /** One variable that is 1 or 0, or one per phase. */
  fields: [string] | [string, string, string, string];
  /** The same for each symptom: the parts after its number. null = not worked out by symptom. */
  symptomFields: [string] | [string, string, string, string] | null;
  screeningOnly?: boolean;
}

/** Of each symptom. */
export const APSS_PARTS: [string, string, string, string] = ["d22", "d23", "d28", "d30"];
export const BIPS_PARTS: [string, string, string, string] = ["d8", "d9", "d14", "d16"];
/** Whether a symptom ever had the syndrome. */
export const LIFETIME_PARTS = { apss: "d17", bips: "d3" } as const;
/** Psychosis by a symptom: ever, and since the previous visit. */
export const PSYCHOSIS_PARTS: Record<"screening" | "followUp", { ever: string; now: string }> = {
  screening: { ever: "a6", now: "a6" },
  followUp: { ever: "c6", now: "c6a" },
};

/** The overall criteria (AC). Psychosis is read by itself, because it also says when. */
export const CRITERIA: CriterionInfo[] = [
  {
    key: "psychosis",
    label: "Psychosis",
    group: "psychosis",
    text: "CAARMS/SIPS psychosis: at psychotic intensity, and often and long enough or dangerous",
    fields: ["ac1"],
    symptomFields: null,
  },
  {
    key: "bips",
    label: "Brief intermittent psychotic (BIPS)",
    group: "sips",
    text: "Brief Intermittent Psychotic Syndrome: psychotic intensity, but too short or too rare for a psychosis",
    fields: ["ac9", "ac10", "ac11", "ac12"],
    symptomFields: BIPS_PARTS,
  },
  {
    key: "apss",
    label: "Attenuated positive (APSS)",
    group: "sips",
    text: "Attenuated Positive Symptom Syndrome: symptoms rated 3 to 5",
    fields: ["ac15", "ac16", "ac17", "ac18"],
    symptomFields: APSS_PARTS,
  },
  {
    key: "grd",
    label: "Genetic risk, deterioration (GRD)",
    group: "sips",
    text: "Genetic Risk and Deterioration: schizotypal disorder or a first-degree relative with psychosis, and a drop in functioning",
    fields: ["ac21", "ac22", "ac23", "ac24"],
    symptomFields: null,
  },
  {
    key: "aps",
    label: "Attenuated psychosis syndrome",
    group: "dsm5",
    text: "DSM-5 Attenuated Psychosis Syndrome: APSS in progression, with distress or disability",
    fields: ["ac32"],
    symptomFields: null,
  },
  {
    key: "uhr",
    label: "Ultra-high risk (UHR)",
    group: "caarms",
    text: "Any of the CAARMS groups below",
    fields: ["ac7"],
    symptomFields: null,
    screeningOnly: true,
  },
  {
    key: "blips",
    label: "Brief limited psychotic (BLIPS)",
    group: "caarms",
    text: "Brief Limited Intermittent Psychotic Symptoms over the past year",
    fields: ["ac2"],
    symptomFields: ["b5"],
    screeningOnly: true,
  },
  {
    key: "frequency",
    label: "Attenuated, by frequency",
    group: "caarms",
    text: "Attenuated psychosis group: psychotic intensity, but too rare (subthreshold frequency)",
    fields: ["ac3"],
    symptomFields: ["b6"],
    screeningOnly: true,
  },
  {
    key: "intensity",
    label: "Attenuated, by intensity",
    group: "caarms",
    text: "Attenuated psychosis group: rated 3 to 5 (subthreshold intensity)",
    fields: ["ac4"],
    symptomFields: ["b19"],
    screeningOnly: true,
  },
  {
    key: "vulnerability",
    label: "Vulnerability",
    group: "caarms",
    text: "Schizotypal disorder or a first-degree relative with psychosis, and low functioning or a drop in it",
    fields: ["ac6"],
    symptomFields: null,
    screeningOnly: true,
  },
];

/* ---------------------------------------------------------------- schedule */

/** Visits at which the study plans a PSYCHS, by arm (1 = CHR, 2 = HC). */
export const SCHEDULE: Record<number, string[]> = {
  1: ["screening", "baseline", "month_1", "month_2", "month_3", "month_6", "month_12", "month_18", "month_24"],
  2: ["screening", "baseline", "month_2", "month_12", "month_24"],
};
