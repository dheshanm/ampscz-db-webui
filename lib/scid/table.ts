/** The Diagnoses tab as rows (diagnoses, criteria, symptoms) by visit. Pure; runs on the server. */

import { type CriteriaSection, DIAGNOSES, type DiagnosisGroup, PSYCHOTIC_SYMPTOMS, scidVar } from "./catalog";
import { type Rating, ratingOf, type ScidData, type SectionCount, sectionCount } from "./evaluate";
import type { ScidVisit, VisitOutcome } from "./history";

/** One entry per visit, in the order of the visits. null = that visit has no SCID, or nothing was coded. */
type ByVisit<T> = (T | null)[];

export interface RatingRow {
  /** Full name of the variable. */
  field: string;
  label: string;
  ratings: ByVisit<Rating>;
}

export interface SectionRows {
  title: string;
  /** What `counts` counts: "manic symptoms". */
  noun: string | null;
  counts: ByVisit<SectionCount>;
  rows: RatingRow[];
}

export interface DiagnosisRow {
  key: string;
  label: string;
  group: DiagnosisGroup;
  /** What "current" and "past" stand for. */
  current: string;
  past: string;
  outcomes: ByVisit<VisitOutcome>;
  /** Without the sections that no visit got to. */
  sections: SectionRows[];
  /** Met, met earlier or unclear at any visit: shown without asking. */
  relevant: boolean;
}

export interface SymptomRows {
  key: string;
  label: string;
  rows: RatingRow[];
}

const ratingRow = (visits: ScidData[], field: string, label: string): RatingRow => ({
  field: scidVar(field),
  label,
  ratings: visits.map((data) => ratingOf(data, field)),
});

function sectionRows(visits: ScidData[], section: CriteriaSection): SectionRows[] {
  const rows = section.items.map((i) => ratingRow(visits, i.field, i.label));
  if (rows.every((r) => r.ratings.every((x) => x === null))) return [];
  return [{ title: section.title, noun: section.count?.noun ?? null, counts: visits.map((d) => sectionCount(d, section)), rows }];
}

export function diagnosisRows(visits: ScidVisit[], dataAt: (event: string) => ScidData): DiagnosisRow[] {
  const data = visits.map((v) => (v.missing ? {} : dataAt(v.event)));
  return DIAGNOSES.map((d) => {
    const outcomes = visits.map((v) => v.outcomes[d.key] ?? null);
    return {
      key: d.key,
      label: d.label,
      group: d.group,
      current: d.current,
      past: d.past,
      outcomes,
      sections: d.criteria.flatMap((s) => sectionRows(data, s)),
      relevant: outcomes.some((o) => o && (o.state === "met" || o.state === "unclear" || o.metEarlier)),
    };
  });
}

export function symptomRows(visits: ScidVisit[], dataAt: (event: string) => ScidData): SymptomRows[] {
  const data = visits.map((v) => (v.missing ? {} : dataAt(v.event)));
  return PSYCHOTIC_SYMPTOMS.map(({ key, label, items }) => ({
    key,
    label,
    rows: items.map((i) => ratingRow(data, i.field, i.label)),
  }));
}

/** Coded subthreshold, threshold or "?" at any visit. */
export const isNotable = (row: RatingRow): boolean => row.ratings.some((r) => r !== null && r !== "absent");
