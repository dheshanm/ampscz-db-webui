/**
 * What the SCID-5 form (scid5_psychosis_mood_substance_abuse) says about each diagnosis: the variables
 * that hold the result, those that rule it out before it is reached, and its criteria.
 *
 * Only data, no logic (see evaluate.ts). In plain words: docs/scid-diagnosis-definitions.md; keep both in step.
 */

export const SCID_FORM = "scid5_psychosis_mood_substance_abuse";

/** Variables are written without their common prefix, as in the SCID itself: "a25". */
export const scidVar = (name: string) => `chrscid_${name}`;

export type DiagnosisGroup = "psychotic" | "mood" | "substance";

export const GROUP_LABELS: Record<DiagnosisGroup, string> = {
  psychotic: "Psychotic disorders",
  mood: "Mood disorders",
  substance: "Substance use disorders",
};

/**
 * Something that settles a diagnosis before its result is reached.
 * A name: an item that rules it out when coded 1, and leaves it open when coded 4 ("?").
 */
export type Gate =
  | string
  /** A ticked box, or an answer. */
  | { field: string; is: string; box?: true; why: string }
  /** Too few symptoms. */
  | { field: string; below: number; why: string };

/** Further information on a diagnosis that is met. */
export interface Detail {
  field: string;
  labels: Record<string, string>;
  /** A checkbox: `labels` by option. */
  box?: true;
}

/** One result. A diagnosis can have one for now and one for the past. */
export interface Episode {
  /** Holds the result: coded 3, or the number of criteria if `needed` is set. */
  field: string;
  needed?: number;
  /** null = the result covers a lifetime. `currentIf` tells whether it is current. */
  time: "current" | "past" | null;
  currentIf?: { field: string; box?: true };
  ruledOutBy: Gate[];
  details?: Detail[];
}

export interface Item {
  field: string;
  label: string;
}

export interface CriteriaSection {
  title: string;
  items: Item[];
  /** Symptoms that are counted against a cutoff. */
  count?: { items: Item[]; needed: number; /** The form's own total. */ total: string; noun: string };
}

export interface Diagnosis {
  key: string;
  label: string;
  group: DiagnosisGroup;
  /** What "current" means for it. */
  current: string;
  past: string;
  /** In order: the first one that is met is the result. */
  episodes: Episode[];
  criteria: CriteriaSection[];
}

const items = (all: Record<string, string>): Item[] => Object.entries(all).map(([field, label]) => ({ field, label }));

/* --------------------------------------------------------------- psychotic */

const NO_PSYCHOTIC: Gate[] = [
  { field: "c1", is: "1", box: true, why: "No psychotic symptom is coded 3" },
  { field: "b23", is: "1", box: true, why: "Never any psychotic symptoms" },
];
const PRIMARY: Gate[] = [
  ...NO_PSYCHOTIC,
  { field: "c1", is: "2", box: true, why: "All psychotic symptoms are due to a substance or medical condition" },
  { field: "c2", is: "1", why: "Psychotic symptoms only during mood episodes" },
];
const PAST_MONTH = { current: "Past month", past: "Not in the past month" };

const CATATONIA: Detail = { field: "c11", box: true, labels: { "1": "With catatonia" } };

const psychotic: Diagnosis[] = [
  {
    key: "schizophrenia",
    label: "Schizophrenia",
    group: "psychotic",
    ...PAST_MONTH,
    episodes: [
      {
        field: "c10",
        time: null,
        currentIf: { field: "c52" },
        ruledOutBy: [...PRIMARY, "c3", "c5", "c6", "c7", "c8", "c9"],
        details: [CATATONIA],
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({
          c3: "A. Two or more core symptoms",
          c4: "D. Never together with a mood episode",
          c5: "D. Mood episodes only a minority of the time",
          c6: "C. Signs for at least 6 months",
          c7: "B. Impaired functioning",
          c8: "E. Not due to a substance or medical condition",
          c9: "F. Not only autism or a communication disorder",
        }),
      },
    ],
  },
  {
    key: "schizophreniform",
    label: "Schizophreniform",
    group: "psychotic",
    ...PAST_MONTH,
    episodes: [
      {
        field: "c14",
        time: null,
        currentIf: { field: "c60" },
        ruledOutBy: [...PRIMARY, "c3", "c5", "c12", "c13"],
        details: [{ field: "c15", labels: { "1": "Provisional" } }],
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({
          c3: "A. Two or more core symptoms",
          c12: "B. 1 to 6 months",
          c13: "D. Not due to a substance or medical condition",
        }),
      },
    ],
  },
  {
    key: "schizoaffective",
    label: "Schizoaffective",
    group: "psychotic",
    ...PAST_MONTH,
    episodes: [
      {
        field: "c26",
        time: null,
        currentIf: { field: "c54" },
        ruledOutBy: [...PRIMARY, "c3", "c22", "c23", "c24", "c25"],
        details: [{ field: "c27", labels: { "1": "Bipolar type", "2": "Depressive type" } }],
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({
          c22: "A. Mood episode together with core symptoms",
          c23: "B. Psychotic symptoms without a mood episode",
          c24: "C. Mood episodes most of the time",
          c25: "D. Not due to a substance or medical condition",
        }),
      },
    ],
  },
  {
    key: "delusional",
    label: "Delusional disorder",
    group: "psychotic",
    ...PAST_MONTH,
    episodes: [
      {
        field: "c37",
        time: null,
        currentIf: { field: "c53" },
        ruledOutBy: [
          ...PRIMARY,
          { field: "c29", is: "1", why: "No delusions" },
          { field: "c30", is: "1", why: "Delusions belong to body dysmorphic or obsessive-compulsive disorder" },
          "c31",
          "c32",
          "c33",
          "c34",
          "c35",
          "c36",
        ],
        details: [
          {
            field: "c38",
            labels: {
              "1": "Persecutory",
              "2": "Jealous",
              "3": "Erotomanic",
              "4": "Somatic",
              "5": "Grandiose",
              "6": "Mixed",
              "7": "Unspecified",
            },
          },
        ],
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({
          c32: "A. Delusions for a month or longer",
          c33: "B. Never criterion A of schizophrenia",
          c34: "C. Functioning not markedly impaired",
          c31: "D. Mood episodes brief in comparison",
          c35: "E. Not due to a substance or medical condition",
          c36: "E. Not another mental disorder",
        }),
      },
    ],
  },
  {
    key: "brief-psychotic",
    label: "Brief psychotic disorder",
    group: "psychotic",
    ...PAST_MONTH,
    episodes: [{ field: "c44", time: null, currentIf: { field: "c61" }, ruledOutBy: [...PRIMARY, "c40", "c41", "c42", "c43"] }],
    criteria: [
      {
        title: "Criteria",
        items: items({
          c40: "A. One or more core symptoms",
          c41: "B. 1 day to 1 month",
          c42: "C. Not another disorder",
          c43: "C. Not due to a substance or medical condition",
        }),
      },
    ],
  },
  {
    key: "other-psychotic",
    label: "Other specified psychotic",
    group: "psychotic",
    ...PAST_MONTH,
    episodes: [
      {
        field: "c50",
        time: null,
        currentIf: { field: "c63" },
        ruledOutBy: [...PRIMARY, "c48", "c49"],
        details: [
          {
            field: "c51",
            labels: {
              "1": "Persistent auditory hallucinations",
              "2": "Delusions with overlapping mood episodes",
              "3": "Attenuated psychosis syndrome",
              "4": "Delusional symptoms in a partner",
              "5": "Postpartum psychosis",
              "6": "Duration not yet clear",
              "7": "Cause not determined",
              "8": "Other type",
              "9": "Unspecified",
            },
          },
        ],
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({
          c48: "Psychotic symptoms without a full diagnosis",
          c49: "Distress or impairment",
          c50: "Not due to a substance or medical condition",
        }),
      },
    ],
  },
  {
    key: "psychotic-medical",
    label: "Due to a medical condition",
    group: "psychotic",
    ...PAST_MONTH,
    episodes: [
      {
        field: "c71",
        time: null,
        currentIf: { field: "c62" },
        ruledOutBy: [
          ...NO_PSYCHOTIC,
          { field: "c67", is: "1", why: "Symptoms not linked in time to a medical condition" },
          "c68",
          "c69",
          "c70",
        ],
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({
          c68: "A. Prominent hallucinations or delusions",
          c69: "B/C. Caused by the condition",
          c70: "E. Distress or impairment",
        }),
      },
    ],
  },
  {
    key: "psychotic-substance",
    label: "Substance-induced",
    group: "psychotic",
    ...PAST_MONTH,
    episodes: [
      {
        field: "c78",
        time: null,
        currentIf: { field: "c62" },
        ruledOutBy: [
          ...NO_PSYCHOTIC,
          { field: "c73", is: "1", why: "Symptoms not linked in time to substance use" },
          "c74",
          "c75",
          "c76",
          "c77",
        ],
        details: [{ field: "c79", labels: { "1": "Onset during intoxication", "2": "Onset during withdrawal" } }],
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({
          c74: "A. Hallucinations or delusions",
          c75: "B. Began with substance use or withdrawal",
          c76: "C. Not better explained otherwise",
          c77: "E. Distress or impairment",
        }),
      },
    ],
  },
];

/* -------------------------------------------------------------------- mood */

const NO_MOOD: Gate[] = [
  {
    field: "d1",
    is: "1",
    box: true,
    why: "Never clinically significant mood symptoms, or explained by schizoaffective disorder",
  },
];

const DEPRESSIVE = [
  "Depressed mood",
  "Loss of interest or pleasure",
  "Appetite or weight change",
  "Sleep change",
  "Psychomotor change",
  "Fatigue",
  "Worthlessness or guilt",
  "Poor concentration",
  "Thoughts of death, suicidality",
];
const MANIC = [
  "Inflated self-esteem",
  "Less need for sleep",
  "More talkative",
  "Racing thoughts",
  "Distractible",
  "Increased activity or agitation",
  "Risky behavior",
];
const DYSTHYMIC = ["Appetite change", "Sleep change", "Low energy", "Low self-esteem", "Poor concentration", "Hopelessness"];

const zip = (fields: string[], labels: string[]): Item[] => fields.map((field, i) => ({ field, label: labels[i] }));

function symptoms(
  title: string,
  noun: string,
  symptomItems: Item[],
  total: string,
  needed: number,
  before: Record<string, string>,
  after: Record<string, string>,
): CriteriaSection {
  return {
    title,
    items: [...items(before), ...symptomItems, ...items(after)],
    count: { items: symptomItems, needed, total, noun },
  };
}

const IMPAIRMENT = "Distress or impairment";
const PRIMARY_MOOD = "Not due to a substance or medical condition";

/** Total of the current manic symptoms. The form's formula adds racing thoughts (a61) twice, see evaluate.ts. */
export const CURRENT_MANIC_TOTAL = "a67";

export const CURRENT_DEPRESSIVE = symptoms(
  "Current major depressive episode",
  "depressive symptoms",
  zip(["a1", "a2", "a3", "a6", "a9", "a12", "a13", "a16", "a17"], DEPRESSIVE),
  "a22",
  5,
  {},
  { a23: IMPAIRMENT, a24: PRIMARY_MOOD },
);
export const PAST_DEPRESSIVE = symptoms(
  "Past major depressive episode",
  "depressive symptoms",
  zip(["a27", "a28", "a29", "a32", "a35", "a38", "a39", "a42", "a43"], DEPRESSIVE),
  "a48",
  5,
  {},
  { a49: IMPAIRMENT, a50: PRIMARY_MOOD },
);
export const CURRENT_MANIC = symptoms(
  "Current manic episode",
  "manic symptoms",
  zip(["a58", "a59", "a60", "a61", "a62", "a63", "a66"], MANIC),
  CURRENT_MANIC_TOTAL,
  3,
  { a54: "Elevated or irritable mood, more energy", a57: "At least 1 week, or hospitalized" },
  { a68: "Marked impairment", a69: PRIMARY_MOOD },
);
export const PAST_MANIC = symptoms(
  "Past manic episode",
  "manic symptoms",
  zip(["a96", "a97", "a98", "a99", "a100", "a101", "a104"], MANIC),
  "a105",
  3,
  { a92: "Elevated or irritable mood, more energy", a95: "At least 1 week, or hospitalized" },
  { a106: "Marked impairment", a107: PRIMARY_MOOD },
);
export const CURRENT_HYPOMANIC = symptoms(
  "Current hypomanic episode",
  "hypomanic symptoms",
  zip(["a75", "a76", "a77", "a78", "a79", "a80", "a83"], MANIC),
  "a84",
  3,
  { a72: "At least 4 days" },
  { a85: "Clear change in functioning", a86: "Noticed by others", a87: "Not severe enough for mania", a90: PRIMARY_MOOD },
);
export const PAST_HYPOMANIC = symptoms(
  "Past hypomanic episode",
  "hypomanic symptoms",
  zip(["a113", "a114", "a115", "a116", "a117", "a118", "a121"], MANIC),
  "a122",
  3,
  { a110: "At least 4 days" },
  { a123: "Clear change in functioning", a124: "Noticed by others", a125: "Not severe enough for mania", a128: PRIMARY_MOOD },
);

/** Mood variables (elevated, irritable) of a manic or hypomanic section: with irritable mood only, it takes 4 symptoms. */
export const MOOD_KIND: Record<string, { elevated: string; irritable: string }> = {
  a67: { elevated: "a55", irritable: "a56" },
  a105: { elevated: "a93", irritable: "a94" },
  a84: { elevated: "a73", irritable: "a74" },
  a122: { elevated: "a111", irritable: "a112" },
};

const BIPOLAR_DETAILS: Detail[] = [
  { field: "d44", labels: { "1": "Partial remission", "2": "Full remission" } },
  { field: "d46", labels: { "1": "Mild", "2": "Moderate", "3": "Severe" } },
  { field: "d51", labels: { "1": "Mild", "2": "Moderate", "3": "Severe" } },
];

const mood: Diagnosis[] = [
  {
    key: "bipolar-1",
    label: "Bipolar I",
    group: "mood",
    ...PAST_MONTH,
    episodes: [
      { field: "d3", time: null, currentIf: { field: "d42" }, ruledOutBy: [...NO_MOOD, "d2"], details: BIPOLAR_DETAILS },
    ],
    criteria: [
      { title: "Criteria", items: items({ d2: "A. At least one manic episode", d3: "B. Not better explained by psychosis" }) },
      CURRENT_MANIC,
      PAST_MANIC,
    ],
  },
  {
    key: "bipolar-2",
    label: "Bipolar II",
    group: "mood",
    ...PAST_MONTH,
    episodes: [
      {
        field: "d9",
        time: null,
        currentIf: { field: "d42" },
        ruledOutBy: [...NO_MOOD, "d5", { field: "d6", is: "1", why: "Has had a manic episode" }, "d7", "d8"],
        details: BIPOLAR_DETAILS,
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({
          d5: "A. Hypomanic and major depressive episode",
          d6: "B. Never a manic episode",
          d7: "C. Not better explained by psychosis",
          d8: "D. Distress or impairment",
        }),
      },
      CURRENT_HYPOMANIC,
      PAST_HYPOMANIC,
    ],
  },
  {
    key: "other-bipolar",
    label: "Other specified bipolar",
    group: "mood",
    ...PAST_MONTH,
    episodes: [
      {
        field: "d23",
        time: null,
        currentIf: { field: "d25", box: true },
        ruledOutBy: [...NO_MOOD, "d21", "d22"],
        details: [
          {
            field: "d24",
            labels: {
              "1": "Short hypomanic and depressive episodes",
              "2": "Hypomanic episodes with too few symptoms",
              "3": "Hypomanic without a depressive episode",
              "4": "Short-duration cyclothymia",
              "5": "Short manic episodes",
              "6": "Cause not determined",
              "7": "Other type",
              "8": "Unspecified",
            },
          },
        ],
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({ d21: "Bipolar symptoms without a full diagnosis", d22: IMPAIRMENT, d23: PRIMARY_MOOD }),
      },
    ],
  },
  {
    key: "cyclothymic",
    label: "Cyclothymic",
    group: "mood",
    current: "Past 2 years",
    past: "Past",
    episodes: [{ field: "a138", time: "current", ruledOutBy: ["a132", "a133", "a134", "a135", "a136", "a137"] }],
    criteria: [
      {
        title: "Criteria",
        items: items({
          a132: "A. Many hypomanic and depressive periods",
          a133: "B. Most of the past 2 years",
          a134: "C. Never a full mood episode",
          a135: "D. Not better explained by psychosis",
          a136: "E. Not due to a substance or medical condition",
          a137: "F. Distress or impairment",
        }),
      },
    ],
  },
  {
    key: "major-depressive",
    label: "Major depressive",
    group: "mood",
    ...PAST_MONTH,
    episodes: [
      {
        field: "d28",
        time: null,
        currentIf: { field: "d58" },
        ruledOutBy: [...NO_MOOD, "d26", "d27"],
        details: [
          { field: "d62", labels: { "1": "Mild", "2": "Moderate", "3": "Severe" } },
          { field: "d60", labels: { "1": "Partial remission", "2": "Full remission" } },
          { field: "d29", labels: { "1": "Single episode", "2": "Recurrent" } },
        ],
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({
          d26: "At least one major depressive episode",
          d27: "D. Not better explained by psychosis",
          d28: "E. Never a manic or hypomanic episode",
        }),
      },
      CURRENT_DEPRESSIVE,
      PAST_DEPRESSIVE,
    ],
  },
  {
    key: "persistent-depressive",
    label: "Persistent depressive",
    group: "mood",
    current: "Past 2 years",
    past: "Before the past 2 years",
    episodes: [
      {
        field: "a153",
        time: "current",
        ruledOutBy: ["a140", "a148", "a149", "a150", "a151", "a152", { field: "a147", below: 2, why: "Fewer than 2 symptoms" }],
        details: [{ field: "a154", labels: { "1": "Early onset", "2": "Late onset" } }],
      },
      {
        field: "a170",
        time: "past",
        ruledOutBy: ["a157", "a165", "a166", "a167", "a168", "a169", { field: "a164", below: 2, why: "Fewer than 2 symptoms" }],
        details: [{ field: "a171", labels: { "1": "Early onset", "2": "Late onset" } }],
      },
    ],
    criteria: [
      symptoms(
        "Past 2 years",
        "symptoms",
        zip(["a141", "a142", "a143", "a144", "a145", "a146"], DYSTHYMIC),
        "a147",
        2,
        { a140: "Depressed mood, more days than not" },
        {
          a148: "Never without symptoms for over 2 months",
          a149: "Never manic, hypomanic or cyclothymic",
          a150: "Not better explained by psychosis",
          a151: PRIMARY_MOOD,
          a152: IMPAIRMENT,
        },
      ),
      symptoms(
        "Before the past 2 years",
        "symptoms",
        zip(["a158", "a159", "a160", "a161", "a162", "a163"], DYSTHYMIC),
        "a164",
        2,
        { a157: "Depressed mood, more days than not" },
        {
          a165: "Never without symptoms for over 2 months",
          a166: "Never manic, hypomanic or cyclothymic",
          a167: "Not better explained by psychosis",
          a168: PRIMARY_MOOD,
          a169: IMPAIRMENT,
        },
      ),
    ],
  },
  {
    key: "premenstrual",
    label: "Premenstrual dysphoric",
    group: "mood",
    current: "Past 12 months",
    past: "Past",
    episodes: [
      {
        field: "a192",
        time: "current",
        ruledOutBy: ["a173", "a188", "a189", "a190", "a191", { field: "a187", below: 5, why: "Fewer than 5 symptoms" }],
        details: [{ field: "a193", labels: { "1": "Provisional", "2": "Definite" } }],
      },
    ],
    criteria: [
      symptoms(
        "Past 12 months",
        "symptoms",
        items({
          a174: "Mood swings",
          a175: "Irritability or conflicts",
          a176: "Depressed mood",
          a177: "Anxiety or tension",
          a179: "Less interest",
          a180: "Poor concentration",
          a181: "Lack of energy",
          a182: "Appetite change or cravings",
          a183: "Sleep change",
          a184: "Feeling overwhelmed",
          a185: "Physical symptoms",
        }),
        "a187",
        5,
        { a173: "Mood symptoms before most periods" },
        {
          a188: "In most cycles of the past year",
          a189: IMPAIRMENT,
          a190: "Not only another disorder getting worse",
          a191: PRIMARY_MOOD,
        },
      ),
    ],
  },
  {
    key: "other-depressive",
    label: "Other specified depressive",
    group: "mood",
    ...PAST_MONTH,
    episodes: [
      {
        field: "d39",
        time: null,
        currentIf: { field: "d41", box: true },
        ruledOutBy: [...NO_MOOD, "d37", "d38"],
        details: [
          {
            field: "d40",
            labels: {
              "1": "Recurrent brief depression",
              "2": "Short depressive episode",
              "3": "Episode with too few symptoms",
              "4": "Cause not determined",
              "5": "Other type",
              "6": "Unspecified",
            },
          },
        ],
      },
    ],
    criteria: [
      {
        title: "Criteria",
        items: items({ d37: "Depressive symptoms without a full diagnosis", d38: IMPAIRMENT, d39: PRIMARY_MOOD }),
      },
    ],
  },
  ...(
    [
      ["bipolar-medical", "Bipolar due to a medical condition", "a198", "a199", "a194", ["a195", "a196", "a197"]],
      ["bipolar-substance", "Substance-induced bipolar", "a206", "a207", "a201", ["a202", "a203", "a204", "a205"]],
      ["depressive-medical", "Depressive due to a medical condition", "a213", "a214", "a209", ["a210", "a211", "a212"]],
      ["depressive-substance", "Substance-induced depressive", "a221", "a222", "a216", ["a217", "a218", "a219", "a220"]],
    ] as const
  ).map(([key, label, field, current, skip, criteria]): Diagnosis => {
    const medical = key.endsWith("medical");
    const texts = medical
      ? ["A. Prominent mood disturbance", "B/C. Caused by the condition", "E. Distress or impairment"]
      : [
          "A. Prominent mood disturbance",
          "B. Began with substance use or withdrawal",
          "C. Not better explained otherwise",
          "E. Distress or impairment",
        ];
    return {
      key,
      label,
      group: "mood",
      ...PAST_MONTH,
      episodes: [
        {
          field,
          time: null,
          currentIf: { field: current, box: true },
          ruledOutBy: [
            {
              field: skip,
              is: "1",
              box: true,
              why: `Symptoms not linked in time to ${medical ? "a medical condition" : "substance use"}`,
            },
            ...criteria,
          ],
        },
      ],
      criteria: [{ title: "Criteria", items: zip([...criteria], texts) }],
    };
  }),
];

/* --------------------------------------------------------------- substance */

export const USE_CRITERIA = [
  "More or longer than intended",
  "Wants or fails to cut down",
  "Much time spent",
  "Craving",
  "Fails obligations",
  "Social problems",
  "Gives up activities",
  "Hazardous use",
  "Despite health problems",
  "Tolerance",
  "Withdrawal",
];

/** Short headings of the same 11 criteria. */
export const USE_CRITERIA_SHORT = [
  "More",
  "Cut down",
  "Time",
  "Craving",
  "Obligations",
  "Social",
  "Activities",
  "Hazard",
  "Health",
  "Tolerance",
  "Withdrawal",
];

const range = (from: number, n: number, step = 1) => Array.from({ length: n }, (_, i) => `e${from + i * step}`);

interface Substance {
  key: string;
  label: string;
  /** Position among the 8 substances, in the order of every list and table of the form. */
  column: number;
  total: string;
  priorTotal: string;
  /** Withdrawal isn't asked for inhalants, PCP and hallucinogens. */
  withdrawal: [now: string, prior: string] | null;
  earlyRemission: string;
}

const SUBSTANCES: Substance[] = [
  {
    key: "cannabis",
    label: "Cannabis",
    column: 1,
    total: "e138_139",
    priorTotal: "e303_305",
    withdrawal: ["e132", "e295"],
    earlyRemission: "e165_166",
  },
  {
    key: "stimulants",
    label: "Stimulants",
    column: 2,
    total: "e140_141",
    priorTotal: "e307_309",
    withdrawal: ["e133", "e296"],
    earlyRemission: "e169_170",
  },
  {
    key: "opioids",
    label: "Opioids",
    column: 3,
    total: "e142_143",
    priorTotal: "e311_313",
    withdrawal: ["e134", "e297"],
    earlyRemission: "e173_174",
  },
  {
    key: "sedatives",
    label: "Sedatives, anxiolytics",
    column: 0,
    total: "e136_137",
    priorTotal: "e299_301",
    withdrawal: ["e131", "e294"],
    earlyRemission: "e160_161",
  },
  {
    key: "hallucinogens",
    label: "Hallucinogens",
    column: 6,
    total: "e148_149",
    priorTotal: "e323_325",
    withdrawal: null,
    earlyRemission: "e185_186",
  },
  {
    key: "pcp",
    label: "PCP, ketamine",
    column: 5,
    total: "e146_147",
    priorTotal: "e319_321",
    withdrawal: null,
    earlyRemission: "e181_182",
  },
  {
    key: "inhalants",
    label: "Inhalants",
    column: 4,
    total: "e144_145",
    priorTotal: "e315_317",
    withdrawal: null,
    earlyRemission: "e177_178",
  },
  {
    key: "other-substance",
    label: "Other or unknown",
    column: 7,
    total: "e150_151",
    priorTotal: "e327_329",
    withdrawal: ["e135", "e298"],
    earlyRemission: "e189_190",
  },
];

/** A use disorder takes 2 criteria. */
const USE_NEEDED = 2;
const USE_TIMES = { current: "Past 12 months", past: "Before the past 12 months" };

const criteriaOfUse = (title: string, fields: string[], total: string): CriteriaSection => {
  const all = zip(fields, USE_CRITERIA);
  return { title, items: all, count: { items: all, needed: USE_NEEDED, total, noun: "criteria" } };
};

const substance: Diagnosis[] = [
  {
    key: "alcohol",
    label: "Alcohol",
    group: "substance",
    ...USE_TIMES,
    episodes: [
      {
        field: "e13_14",
        needed: USE_NEEDED,
        time: "current",
        ruledOutBy: [
          { field: "e1_a", is: "1", why: "Denies any lifetime alcohol use" },
          { field: "e1_b", is: "2", why: "Drank fewer than 6 times in the past 12 months" },
        ],
        details: [{ field: "e18", box: true, labels: { "1": "Early remission" } }],
      },
      {
        field: "e33",
        needed: USE_NEEDED,
        time: "past",
        ruledOutBy: [
          { field: "e1_a", is: "1", why: "Denies any lifetime alcohol use" },
          { field: "e20", is: "2", why: "Never drank 6 times within 12 months" },
        ],
        details: [{ field: "e36", box: true, labels: { "0": "Not in remission", "2": "Sustained remission" } }],
      },
    ],
    criteria: [
      criteriaOfUse("Past 12 months", range(2, 11), "e13_14"),
      criteriaOfUse("Worst earlier 12 months", range(22, 11), "e33"),
    ],
  },
  ...SUBSTANCES.map(({ key, label, column, total, priorTotal, withdrawal, earlyRemission }): Diagnosis => {
    const never: Gate = { field: "no_drug_lifetime", is: "1", box: true, why: "Denies any lifetime drug use" };
    return {
      key,
      label,
      group: "substance",
      ...USE_TIMES,
      episodes: [
        {
          field: total,
          needed: USE_NEEDED,
          time: "current",
          ruledOutBy: [never, { field: `e${39 + column}`, is: "1", why: "Used 6 times or fewer in the past 12 months" }],
          details: [{ field: earlyRemission, labels: { "1": "Early remission" } }],
        },
        {
          field: priorTotal,
          needed: USE_NEEDED,
          time: "past",
          ruledOutBy: [never, { field: `e${194 + column}`, is: "1", why: "Never used more than 6 times within a year" }],
          details: [{ field: `e${341 + column}`, labels: { "0": "Not in remission", "2": "Sustained remission" } }],
        },
      ],
      criteria: [
        criteriaOfUse("Past 12 months", [...range(51 + column, 10, 8), ...(withdrawal ? [withdrawal[0]] : [])], total),
        criteriaOfUse(
          "Worst earlier 12 months",
          [...range(214 + column, 10, 8), ...(withdrawal ? [withdrawal[1]] : [])],
          priorTotal,
        ),
      ],
    };
  }),
];

export const DIAGNOSES: Diagnosis[] = [...psychotic, ...mood, ...substance];

/* ------------------------------------------------------ psychotic symptoms */

export interface SymptomGroup {
  key: string;
  label: string;
  items: Item[];
}

/**
 * Module B, whether or not they lead to a diagnosis. Asked as "have you ever", but a later visit can rate a
 * symptom lower than an earlier one.
 */
export const PSYCHOTIC_SYMPTOMS: SymptomGroup[] = [
  {
    key: "delusions",
    label: "Delusions",
    items: items({
      b1: "Reference",
      b2: "Persecutory",
      b3: "Grandiose",
      b4: "Somatic",
      b5: "Guilt",
      b6: "Jealous",
      b7: "Erotomanic",
      b8: "Religious",
      b9: "Being controlled",
      b10: "Thought insertion",
      b11: "Thought withdrawal",
      b12: "Thought broadcasting",
      b13: "Other delusions",
    }),
  },
  {
    key: "hallucinations",
    label: "Hallucinations",
    items: items({ b16: "Auditory", b17: "Visual", b18: "Tactile", b19: "Somatic", b20: "Gustatory", b21: "Olfactory" }),
  },
  {
    key: "disorganized",
    label: "Disorganized and catatonic",
    items: items({
      b24: "Disorganized speech",
      b26: "Disorganized behavior",
      b27: "Stupor",
      b28: "Grimacing",
      b29: "Mannerism",
      b30: "Posturing",
      b31: "Agitation",
      b32: "Stereotypy",
      b33: "Mutism",
      b34: "Echolalia",
      b35: "Negativism",
      b36: "Echopraxia",
      b37: "Catalepsy",
      b38: "Waxy flexibility",
    }),
  },
  { key: "negative", label: "Negative", items: items({ b40: "Avolition", b42: "Diminished expression" }) },
];
