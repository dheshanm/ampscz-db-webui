/** One visit's SCID in short, for the summary above its form (pure; runs on the server). */

import {
  type CriteriaSection,
  CURRENT_DEPRESSIVE,
  CURRENT_HYPOMANIC,
  CURRENT_MANIC,
  DIAGNOSES,
  type DiagnosisGroup,
  PAST_DEPRESSIVE,
  PAST_HYPOMANIC,
  PAST_MANIC,
  PSYCHOTIC_SYMPTOMS,
  scidVar,
} from "./catalog";
import { hasRatings, type Rating, ratingOf, type ScidData, type SectionCount, sectionCount } from "./evaluate";
import { scidHistory, type VisitOutcome } from "./history";

export interface RatedItem {
  /** Full name of the variable. */
  field: string;
  label: string;
  rating: Rating | null;
}

export interface DiagnosisSummary {
  key: string;
  label: string;
  group: DiagnosisGroup;
  current: string;
  past: string;
  outcome: VisitOutcome;
  /** The previous SCID, if it says that this diagnosis isn't met, and no earlier one says that it is. */
  newSince: string | null;
}

/** Symptoms or criteria counted against a cutoff. */
export interface CountSummary {
  key: string;
  label: string;
  period: string;
  isPast: boolean;
  count: SectionCount;
  items: RatedItem[];
}

export interface SymptomSummary {
  key: string;
  label: string;
  /** Subthreshold, threshold or "?". */
  notable: RatedItem[];
  nAbsent: number;
  nNotAssessed: number;
}

export interface VisitSummary {
  /** Met or unclear at this visit, or met earlier; in this order. */
  diagnoses: DiagnosisSummary[];
  nNotMet: number;
  nNotAssessed: number;
  /** Mood episodes with at least one symptom. */
  moodCounts: CountSummary[];
  /** Substances whose criteria were asked about. */
  substanceCounts: CountSummary[];
  symptoms: SymptomSummary[];
}

const MOOD: [label: string, now: CriteriaSection, past: CriteriaSection][] = [
  ["Depressive symptoms", CURRENT_DEPRESSIVE, PAST_DEPRESSIVE],
  ["Manic symptoms", CURRENT_MANIC, PAST_MANIC],
  ["Hypomanic symptoms", CURRENT_HYPOMANIC, PAST_HYPOMANIC],
];

const PERIODS = { mood: ["Current episode", "Past episode"], substance: ["Past year", "Earlier"] } as const;

function counts(
  data: ScidData,
  kind: keyof typeof PERIODS,
  key: string,
  label: string,
  sections: CriteriaSection[],
): CountSummary[] {
  return sections.flatMap((section, i) => {
    const count = sectionCount(data, section);
    if (!count) return [];
    const items = section.count!.items.map((x) => ({ field: scidVar(x.field), label: x.label, rating: ratingOf(data, x.field) }));
    return [{ key: `${key}-${i}`, label, period: PERIODS[kind][i], isPast: i === 1, count, items }];
  });
}

const rank = (o: VisitOutcome) => (o.state === "met" ? (o.time === "current" ? 0 : 1) : o.state === "unclear" ? 2 : 3);

/**
 * null if nothing was rated at this visit.
 * @param values the subject's values by event (getSubjectValues)
 */
export function summarizeVisit(values: Record<string, ScidData>, event: string): VisitSummary | null {
  const data = values[event];
  if (!data || !hasRatings(data)) return null;

  const visits = scidHistory(Object.entries(values).map(([e, d]) => ({ event: e, data: d }))).filter((v) => !v.missing);
  const at = visits.findIndex((v) => v.event === event);
  const { outcomes } = visits[at];
  const previous = at > 0 ? visits[at - 1] : null;
  const metBefore = (key: string) => visits.slice(0, at).some((v) => v.outcomes[key].state === "met");

  const all = DIAGNOSES.map((d): DiagnosisSummary => {
    const outcome = outcomes[d.key];
    const before = previous?.outcomes[d.key];
    const isNew = outcome.state === "met" && before?.state === "notMet" && !before.partial && !metBefore(d.key);
    return {
      key: d.key,
      label: d.label,
      group: d.group,
      current: d.current,
      past: d.past,
      outcome,
      newSince: isNew ? previous!.event : null,
    };
  });
  const shown = all.filter((d) => d.outcome.state === "met" || d.outcome.state === "unclear" || d.outcome.metEarlier);
  const rest = all.filter((d) => !shown.includes(d));

  return {
    diagnoses: shown.sort((a, b) => rank(a.outcome) - rank(b.outcome)),
    nNotMet: rest.filter((d) => d.outcome.state === "notMet").length,
    nNotAssessed: rest.filter((d) => d.outcome.state === "notAssessed").length,
    moodCounts: MOOD.flatMap(([label, ...sections]) => counts(data, "mood", label, label, sections)).filter((c) => c.count.n > 0),
    substanceCounts: DIAGNOSES.filter((d) => d.group === "substance").flatMap((d) =>
      counts(data, "substance", d.key, d.label, d.criteria),
    ),
    symptoms: PSYCHOTIC_SYMPTOMS.map(({ key, label, items }) => {
      const rated = items.map((i): RatedItem => ({ field: scidVar(i.field), label: i.label, rating: ratingOf(data, i.field) }));
      return {
        key,
        label,
        notable: rated.filter((r) => r.rating !== null && r.rating !== "absent"),
        nAbsent: rated.filter((r) => r.rating === "absent").length,
        nNotAssessed: rated.filter((r) => r.rating === null).length,
      };
    }),
  };
}
