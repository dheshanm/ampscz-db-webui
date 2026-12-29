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

/** In plain words, for readers without a clinical background. */
export const SYMPTOM_GROUP_TEXTS: Record<SymptomGroup, string> = {
  ideas: "Unusual beliefs and thoughts, such as feeling watched or having special powers",
  perception: "Hearing, seeing, smelling, tasting or feeling things in an unusual way, or that others don’t notice",
  communication: "How well the person gets a point across when speaking",
};

export interface Symptom {
  /** 1–15, as in the names of its variables. */
  n: number;
  label: string;
  /** Title of its section in the form, after "P1 - " (checked by psychs.db.test.ts). */
  formTitle: string;
  /** In plain words, after the questions that the form asks. */
  text: string;
  group: SymptomGroup;
}

const symptoms = (group: SymptomGroup, from: number, rows: [label: string, formTitle: string, text: string][]): Symptom[] =>
  rows.map(([label, formTitle, text], i) => ({ n: from + i, label, formTitle, text, group }));

export const SYMPTOMS: Symptom[] = [
  ...symptoms("ideas", 1, [
    [
      "Unusual thoughts",
      "Unusual Thoughts and Experiences",
      "Feeling that something odd is going on, that the world has changed, or that others can hear one’s thoughts",
    ],
    [
      "Suspiciousness",
      "Suspiciousness/Paranoia, Including Persecutory Ideas of Reference",
      "Mistrusting others, or feeling watched, singled out or talked about (paranoia)",
    ],
    ["Somatic ideas", "Unusual Somatic Ideas", "Unusual worries or beliefs about one’s own body or health"],
    ["Ideas of guilt", "Ideas of Guilt", "Blaming oneself, or believing that one deserves to be punished"],
    ["Jealous ideas", "Jealous Ideas", "Unusual suspicion that a partner is unfaithful, or jealousy of others"],
    [
      "Religious ideas",
      "Unusual Religious Ideas",
      "Unusual religious or philosophical beliefs, such as being chosen by God or able to save others",
    ],
    ["Erotomanic ideas", "Erotomanic Ideas", "Believing that someone is in love with oneself"],
    ["Grandiosity", "Grandiosity", "Feeling especially important, gifted or powerful, or having unrealistic plans"],
  ]),
  ...symptoms("perception", 9, [
    [
      "Auditory",
      "Auditory Perceptual Abnormalities",
      "Sounds seem different, or the person hears sounds or voices that others don’t",
    ],
    [
      "Visual",
      "Visual Perceptual Abnormalities",
      "Things look different, or the person sees shadows, figures or people that others don’t",
    ],
    ["Olfactory", "Olfactory Perceptual Abnormalities", "Smells seem different, or the person smells things that others don’t"],
    ["Gustatory", "Gustatory Perceptual Abnormalities", "Tastes seem different, or there are odd tastes in the mouth"],
    [
      "Tactile",
      "Tactile Perceptual Abnormalities",
      "Strange feelings on or just beneath the skin, such as tingling, pressure or burning",
    ],
    ["Somatic", "Somatic Perceptual Abnormalities", "Strange feelings inside the body, or a sense that parts of it have changed"],
  ]),
  ...symptoms("communication", 15, [
    [
      "Disorganized communication",
      "Disorganized Communication Expression",
      "Speech that is hard to follow: losing the thread, rambling or not finding the right words",
    ],
  ]),
];

/** As the form numbers them: 3 → "P3". Not to be mixed up with the P1–P5 of the SIPS (SCORES.sips.parts). */
export const symptomCode = (n: number) => `P${n}`;
export const symptomName = (n: number) => `${symptomCode(n)} ${SYMPTOMS[n - 1].label}`;

/** Several at once: [1, 3, 4, 5, 6] → "P1, P3–P6". */
export function symptomCodes(ns: number[]): string {
  const runs: [number, number][] = [];
  for (const n of ns) {
    const last = runs.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else runs.push([n, n]);
  }
  return runs
    .map(([from, to]) =>
      from === to ? symptomCode(from) : `${symptomCode(from)}${to > from + 1 ? "–" : ", "}${symptomCode(to)}`,
    )
    .join(", ");
}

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

/** What a severity stands for, in plain words. */
export const severityRange = (severity: number): string =>
  severity === 0
    ? "Not present."
    : severity < ATTENUATED
      ? "Below the attenuated range (3 to 5)."
      : severity < PSYCHOTIC
        ? "In the attenuated range (3 to 5): clearly present, but weaker than in a psychosis."
        : "Psychotic intensity. Whether it counts as a psychosis also depends on frequency, duration and danger.";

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

export interface ScorePart {
  /** "P1", "UTC" */
  code: string;
  label: string;
}

export interface Score {
  label: string;
  max: number;
  /** How it is made, for the tooltip. */
  text: string;
  /** The highest value of each group of symptoms is added up. */
  groups: number[][];
  /** What the interview calls each group. Its own numbers, not those of the PSYCHS. */
  parts?: ScorePart[];
  /** Severity × frequency instead of severity. */
  timesFrequency?: boolean;
}

/**
 * Of the past month. Groups and rules as published: Woods et al. 2024, doi:10.1111/eip.13457, Table 1 and 3.1.7–3.1.9.
 * They agree with forms_derived.calculated_outcomes (psychs.db.test.ts).
 */
export const SCORES: Record<ScoreKey, Score> = {
  psychs: {
    label: "PSYCHS total",
    max: 90,
    text: "Severities of all 15 symptoms, added up",
    groups: SYMPTOMS.map((s) => [s.n]),
  },
  sips: {
    label: "SIPS total",
    max: 30,
    text: "As the SIPS interview counts it: the 15 symptoms form 5 items, each as severe as its worst symptom, added up",
    groups: [[1, 3, 4, 5, 6], [2], [7, 8], [9, 10, 11, 12, 13, 14], [15]],
    parts: [
      { code: "P1", label: "Unusual thought content" },
      { code: "P2", label: "Suspiciousness" },
      { code: "P3", label: "Grandiose ideas" },
      { code: "P4", label: "Perceptual abnormalities" },
      { code: "P5", label: "Disorganized communication" },
    ],
  },
  caarms: {
    label: "CAARMS total",
    max: 144,
    text: "As the CAARMS interview counts it: severity × frequency, the highest of each of 4 groups of symptoms, added up",
    groups: [[1], [2, 3, 4, 5, 6, 7, 8], [9, 10, 11, 12, 13, 14], [15]],
    parts: [
      { code: "UTC", label: "Unusual thought content" },
      { code: "NBI", label: "Non-bizarre ideas" },
      { code: "PA", label: "Perceptual abnormalities" },
      { code: "DS", label: "Disorganized speech" },
    ],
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

/** Behind the status, in plain words. The form takes the most active phase (AC.27–AC.31). */
export const STATUS_DETAILS: Record<Status, string> = {
  psychosis: "Once the criteria are met, the form normally keeps this status at the later visits",
  progression: "At least one risk syndrome is active and began or worsened recently",
  persistence: "At least one risk syndrome is active, but none began or worsened recently",
  partialRemission: "No risk syndrome is active any more, and at least one has eased only recently or in part",
  fullRemission: "All risk syndromes that were once met have eased for longer",
  never: "Neither a risk syndrome nor a psychosis has been found up to this visit",
  undetermined: "Something that the form needs for its result isn’t recorded",
};

/** Terms of the PSYCHS, in plain words. */
export const TERMS = {
  chr: "Clinical high risk (CHR): signs that a psychosis could develop, without one being present. The risk syndromes are APSS, BIPS and GRD.",
  interviews:
    "SIPS and CAARMS are the two established interviews for this risk. The PSYCHS brings them together and gives the results of both.",
  positive: "“Positive” symptoms are experiences that are added, such as hearing voices. It doesn’t mean that they are good.",
  criteria:
    "Rules that turn ratings into results: how severe, how often, since when, and how the person functions. A syndrome in remission still counts as met.",
} as const;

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
    text: "At least one symptom reached psychotic intensity (6), and was frequent and lasting enough, or dangerous",
    fields: ["ac1"],
    symptomFields: null,
  },
  {
    key: "bips",
    label: "Brief intermittent psychotic (BIPS)",
    group: "sips",
    text: "Brief Intermittent Psychotic Syndrome, a risk syndrome: symptoms reached psychotic intensity (6), but too briefly or too rarely for a psychosis",
    fields: ["ac9", "ac10", "ac11", "ac12"],
    symptomFields: BIPS_PARTS,
  },
  {
    key: "apss",
    label: "Attenuated positive (APSS)",
    group: "sips",
    text: "Attenuated Positive Symptom Syndrome, the most common risk syndrome: symptoms like those of a psychosis, but weaker (rated 3 to 5)",
    fields: ["ac15", "ac16", "ac17", "ac18"],
    symptomFields: APSS_PARTS,
  },
  {
    key: "grd",
    label: "Genetic risk, deterioration (GRD)",
    group: "sips",
    text: "Genetic Risk and Deterioration, a risk syndrome: a parent, sibling or child with a psychosis, or a schizotypal personality disorder, together with a drop in daily functioning",
    fields: ["ac21", "ac22", "ac23", "ac24"],
    symptomFields: null,
  },
  {
    key: "aps",
    label: "Attenuated psychosis syndrome",
    group: "dsm5",
    text: "The related diagnosis in the DSM-5, the manual of psychiatric diagnoses: APSS in progression that also causes distress or disability",
    fields: ["ac32"],
    symptomFields: null,
  },
  {
    key: "uhr",
    label: "Ultra-high risk (UHR)",
    group: "caarms",
    text: "The CAARMS term for clinical high risk: at least one of its groups is met",
    fields: ["ac7"],
    symptomFields: null,
    screeningOnly: true,
  },
  {
    key: "blips",
    label: "Brief limited psychotic (BLIPS)",
    group: "caarms",
    text: "Brief Limited Intermittent Psychotic Symptoms: psychotic symptoms over the past year that ended by themselves after a short time",
    fields: ["ac2"],
    symptomFields: ["b5"],
    screeningOnly: true,
  },
  {
    key: "frequency",
    label: "Attenuated, by frequency",
    group: "caarms",
    text: "CAARMS attenuated psychosis group: symptoms reached psychotic intensity (6), but too rarely for a psychosis",
    fields: ["ac3"],
    symptomFields: ["b6"],
    screeningOnly: true,
  },
  {
    key: "intensity",
    label: "Attenuated, by intensity",
    group: "caarms",
    text: "CAARMS attenuated psychosis group: symptoms like those of a psychosis, but weaker (rated 3 to 5)",
    fields: ["ac4"],
    symptomFields: ["b19"],
    screeningOnly: true,
  },
  {
    key: "vulnerability",
    label: "Vulnerability",
    group: "caarms",
    text: "CAARMS vulnerability group: a parent, sibling or child with a psychosis, or a schizotypal personality disorder, together with low or reduced daily functioning",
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
