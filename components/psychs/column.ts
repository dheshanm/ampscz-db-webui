import type { useGridKeys } from "@/components/charts/use-grid-keys";
import type { VisitColumn } from "@/components/subject/visit-table";
import type { PsychsResult } from "@/lib/psychs/evaluate";
import type { PsychsVisit } from "@/lib/psychs/history";

/** A visit in the tables of the PSYCHS tab. `href` leads to the form with symptoms 1–8. */
export type PsychsColumn = VisitColumn &
  PsychsVisit & {
    /** The form with symptoms 9–15 and the overall criteria. */
    criteriaHref: string;
  };

/** One with ratings. */
export type RatedColumn = PsychsColumn & { result: PsychsResult };

export type CellProps = ReturnType<typeof useGridKeys>["cellProps"];

/** The widths of a column, the same in both tables so that their visits line up. */
export const COLUMN = { what: "PSYCHS", minColumn: 6, maxColumn: 11 } as const;

export const isRated = (visit: PsychsColumn): visit is RatedColumn => visit.result !== null;

/** The form in which a symptom is rated. */
export const symptomHref = (visit: PsychsColumn, n: number) => ({ href: n <= 8 ? visit.href : visit.criteriaHref });
