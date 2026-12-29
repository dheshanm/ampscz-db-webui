import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import Link from "@/components/nav/app-link";
import { eventLabel } from "@/lib/events";
import { formatStudyDay } from "@/lib/medications";
import { cn } from "@/lib/utils";
import { MISSING_FILL } from "./marks";

/** The frame of the tables in the Diagnoses tab: a column per visit. */

export interface VisitColumn {
  event: string;
  date: string | null;
  /** Study day of the interview. */
  day: number | null;
  missing: string | null;
  /** The form at this visit. */
  href: string;
}

export const FIRST = "sticky left-0 z-10 border-b bg-background px-3 text-left font-normal";
export const CELL = "border-b border-l p-0 align-top";
export const CELL_LINK =
  "block h-full px-2.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** A link to one variable of a visit's form. */
export const fieldHref = (visit: VisitColumn, field: string) =>
  `${visit.href}${visit.href.includes("?") ? "&" : "?"}${new URLSearchParams({ field })}`;

/** Columns next to the names: at least one, for a subject without any SCID. */
export const spanOf = (visits: VisitColumn[]) => Math.max(1, visits.length);

export function VisitTable({ visits, label, children }: { visits: VisitColumn[]; label: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      {/* h-px: lets the links fill their cells */}
      <table
        className="h-px w-full table-fixed border-separate border-spacing-0 text-xs [&_tbody_tr:last-child>*]:border-b-0"
        style={{ minWidth: `${14 + visits.length * 10}rem` }}
      >
        {/* Fixed widths: the visits line up in both tables */}
        <colgroup>
          <col className="w-56 lg:w-64" />
          {visits.map((v) => (
            <col key={v.event} />
          ))}
        </colgroup>
        <thead>
          <tr className="align-top">
            <th scope="col" className={cn(FIRST, "py-2 font-medium")}>
              {label}
            </th>
            {visits.map((v) => (
              <th key={v.event} scope="col" className={cn(CELL, "px-2.5 py-2 text-left font-normal")}>
                <Link href={v.href} className="text-sm font-medium hover:underline" title={`Open the form: ${v.event}`}>
                  {eventLabel(v.event)}
                </Link>
                <div className="text-muted-foreground tabular-nums">
                  {v.date ?? "No date"}
                  {v.day !== null && ` · ${formatStudyDay(v.day)}`}
                </div>
                {v.missing && <div className="mt-0.5 font-medium">No SCID: {v.missing}</div>}
              </th>
            ))}
            {visits.length === 0 && <td className={CELL} />}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function GroupRow({ label, visits }: { label: string; visits: VisitColumn[] }) {
  return (
    <tr>
      <th
        scope="rowgroup"
        colSpan={spanOf(visits) + 1}
        className="border-b bg-muted/60 px-3 py-1 text-left text-[11px] font-medium text-muted-foreground"
      >
        {/* Stays in view while the visits scroll */}
        <span className="sticky left-3">{label}</span>
      </th>
    </tr>
  );
}

export function NoneRow({ visits, children }: { visits: VisitColumn[]; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={spanOf(visits) + 1} className="px-3 py-6 text-center text-sm text-muted-foreground">
        {children}
      </td>
    </tr>
  );
}

/** The name of a diagnosis: a button if it has criteria to open. */
export function RowName({ label, open, onToggle }: { label: string; open: boolean; onToggle?: () => void }) {
  return (
    <th scope="row" className={cn(FIRST, "py-0 align-top")}>
      {onToggle ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="-ml-1.5 flex w-full cursor-pointer items-center gap-1 rounded-sm py-2 text-left text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight
            aria-hidden
            className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")}
          />
          {label}
        </button>
      ) : (
        <span className="block py-2 pl-3 text-sm font-medium">{label}</span>
      )}
    </th>
  );
}

export const SECTION_NAME = cn(FIRST, "bg-[color-mix(in_oklab,var(--muted)_25%,var(--background))] py-1.5 pl-6 font-medium");

export const MissingCell = () => <td className={CELL} style={MISSING_FILL} aria-label="No SCID" />;
