"use client";

import type { ReactNode } from "react";
import Link from "@/components/nav/app-link";
import { eventLabel } from "@/lib/events";
import { formatStudyDay } from "@/lib/medications";
import type { State } from "@/lib/scid/evaluate";
import type { findSchizotypal, NotedItem } from "@/lib/scid/schizotypal";
import { cn } from "@/lib/utils";
import { DiagnosisMark, type DiagnosisMarkKind, RATING_LABELS, RatingMark } from "./marks";
import { CELL, CELL_LINK, FIRST, RowName, SECTION_NAME, spanOf, type VisitColumn } from "@/components/subject/visit-table";

export interface PersonalityRow {
  result: NonNullable<ReturnType<typeof findSchizotypal>>;
  /** Study day of the interview. */
  day: number | null;
  /** The form at the visit of the rating. */
  href: string;
}

export const PERSONALITY_MARKS: Record<State, DiagnosisMarkKind | null> = {
  met: "current",
  unclear: "unclear",
  notMet: null,
  notAssessed: null,
};

export const PERSONALITY_TEXTS: Record<State, string> = {
  met: "Met",
  unclear: "Unclear",
  notMet: "Not met",
  notAssessed: "Not settled",
};

/** Rated once, before the first SCID: its cells span the visits instead of adding a column that is empty for all others. */
export function PersonalityRows({
  row: { result: r, day, href },
  visits,
  open,
  onToggle,
}: {
  row: PersonalityRow;
  visits: VisitColumn[];
  open: boolean;
  onToggle: () => void;
}) {
  const kind = PERSONALITY_MARKS[r.state];
  const linkTo = (field: string) => `${href}${href.includes("?") ? "&" : "?"}${new URLSearchParams({ field })}`;
  const span = spanOf(visits);
  return (
    <>
      <tr>
        <RowName label="Schizotypal" open={open} onToggle={onToggle} />
        {/* No tint: across all visits it would look like a result of each. */}
        <td colSpan={span} className={CELL}>
          <Link href={linkTo(r.field)} prefetch={false} title={r.field} className={cn(CELL_LINK, "py-2")}>
            <span className={cn("flex items-center gap-1.5", r.state === "met" ? "font-medium" : "text-muted-foreground")}>
              {kind && <DiagnosisMark kind={kind} />}
              {PERSONALITY_TEXTS[r.state]}
              <span className="font-normal text-muted-foreground">· {r.reason ?? `${r.count.n} of ${r.count.of} criteria`}</span>
            </span>
            <span className="mt-0.5 block text-muted-foreground tabular-nums">
              Rated only at {eventLabel(r.event)}, {r.date ?? "no date"}
              {day !== null && ` · ${formatStudyDay(day)}`}
            </span>
          </Link>
        </td>
      </tr>
      {open && (
        <>
          <ItemRows
            title="Criteria"
            text={
              <>
                <span className="font-medium">
                  {r.count.n} of {r.count.of}
                </span>{" "}
                <span className="text-muted-foreground">criteria, needs {r.count.needed}</span>
              </>
            }
            items={r.criteria}
            span={span}
            linkTo={linkTo}
          />
          <ItemRows
            title="Paranoid items"
            text={<span className="text-muted-foreground">The highest rating is the criterion “Suspicious or paranoid”</span>}
            items={r.paranoid}
            span={span}
            linkTo={linkTo}
          />
        </>
      )}
    </>
  );
}

function ItemRows({
  title,
  text,
  items,
  span,
  linkTo,
}: {
  title: string;
  text: ReactNode;
  items: NotedItem[];
  span: number;
  linkTo: (field: string) => string;
}) {
  return (
    <>
      <tr className="bg-muted/25">
        <th scope="row" className={SECTION_NAME}>
          {title}
        </th>
        <td colSpan={span} className={cn(CELL, "px-2.5 py-1.5 tabular-nums")}>
          {text}
        </td>
      </tr>
      {items.map((i) => (
        <tr key={i.field}>
          <th scope="row" className={cn(FIRST, "py-1.5 pl-6 text-muted-foreground")}>
            {i.label}
          </th>
          <td colSpan={span} className={CELL}>
            <Link href={linkTo(i.field)} prefetch={false} title={i.field} className={cn(CELL_LINK, "py-1.5")}>
              <span className={cn("flex items-center gap-1.5", (!i.rating || i.rating === "absent") && "text-muted-foreground")}>
                {i.rating && <RatingMark rating={i.rating} />}
                {i.rating ? RATING_LABELS[i.rating] : "Not assessed"}
              </span>
            </Link>
          </td>
        </tr>
      ))}
    </>
  );
}
