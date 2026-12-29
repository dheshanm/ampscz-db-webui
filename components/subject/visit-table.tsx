import { ChevronRight } from "lucide-react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import Link from "@/components/nav/app-link";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { eventLabel } from "@/lib/events";
import { formatStudyDay } from "@/lib/medications";
import { cn } from "@/lib/utils";

/** The frame of the tables with a column per visit, in the tabs of the instruments (Diagnoses, PSYCHS). */

/** Fill of a visit without the interview. */
export const MISSING_FILL: CSSProperties = {
  background:
    "repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in oklab, var(--foreground) 7%, transparent) 5px 6px)",
};

export interface VisitColumn {
  event: string;
  date: string | null;
  /** Study day of the interview. */
  day: number | null;
  /** Why there is no interview; null = there is one. */
  missing: string | null;
  /** The form at this visit. */
  href: string;
}

export const FIRST = "sticky left-0 z-10 border-b bg-background px-3 text-left font-normal";
export const CELL = "border-b border-l p-0 align-top";
export const CELL_LINK =
  "block h-full px-2.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** A link to one variable of a visit's form. */
export const fieldHref = ({ href }: { href: string }, field: string) =>
  `${href}${href.includes("?") ? "&" : "?"}${new URLSearchParams({ field })}`;

/** Columns next to the names: at least one, for a subject without any interview. */
export const spanOf = (visits: VisitColumn[]) => Math.max(1, visits.length);

export function VisitTable({
  visits,
  label,
  what,
  minColumn = 10,
  maxColumn,
  children,
  ...table
}: Omit<ComponentProps<"table">, "className" | "style"> & {
  visits: VisitColumn[];
  /** Of the column with the names. */
  label: string;
  /** What a visit can lack: "SCID". */
  what: string;
  /** Narrowest width of a visit, in rem. */
  minColumn?: number;
  /** Widest, for tables of numbers: a few visits would otherwise be stretched over the page. */
  maxColumn?: number;
}) {
  return (
    <div
      className="overflow-x-auto rounded-lg border"
      style={maxColumn ? { maxWidth: `${16 + Math.max(2, visits.length) * maxColumn}rem` } : undefined}
    >
      {/* h-px: lets the links fill their cells */}
      <table
        {...table}
        className="h-px w-full table-fixed border-separate border-spacing-0 text-xs [&_tbody_tr:last-child>*]:border-b-0"
        style={{ minWidth: `${14 + visits.length * minColumn}rem` }}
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
                {v.missing && (
                  <div className="mt-0.5 font-medium">
                    No {what}: {v.missing}
                  </div>
                )}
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

/** The name of a row, such as a diagnosis: a button if there is something to open. */
export function RowName({
  code,
  label,
  open,
  onToggle,
  compact,
  hint,
  children,
}: {
  /** Its number in the form, "P1", in a column of its own. */
  code?: string;
  label: string;
  open: boolean;
  onToggle?: () => void;
  /** For tables with many low rows. */
  compact?: boolean;
  /** What it means, as a tooltip. */
  hint?: ReactNode;
  /** Below the name. */
  children?: ReactNode;
}) {
  const size = compact ? "py-1.5 text-xs" : "py-2 text-sm font-medium";
  const name = onToggle ? (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={cn(
        "-ml-1.5 flex w-full cursor-pointer items-center gap-1 rounded-sm text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
        size,
      )}
    >
      <ChevronRight
        aria-hidden
        className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")}
      />
      {code && <span className="w-6 shrink-0 text-muted-foreground tabular-nums">{code}</span>}
      {label}
    </button>
  ) : (
    <span
      tabIndex={hint ? 0 : undefined}
      className={cn(
        "block pl-3",
        size,
        hint && "cursor-help rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
      )}
    >
      {label}
    </span>
  );
  return (
    <th scope="row" className={cn(FIRST, "py-0 align-top")}>
      {hint ? (
        <Tooltip disableHoverableContent>
          <TooltipTrigger asChild>{name}</TooltipTrigger>
          <TooltipCard className="max-w-80 space-y-1">
            <div className="font-medium">{[code, label].filter(Boolean).join(" ")}</div>
            <div className="font-normal">{hint}</div>
          </TooltipCard>
        </Tooltip>
      ) : (
        name
      )}
      {children}
    </th>
  );
}

export const SECTION_NAME = cn(FIRST, "bg-[color-mix(in_oklab,var(--muted)_25%,var(--background))] py-1.5 pl-6 font-medium");

/** `cell`: in a table with arrow keys, what makes it one of their stops (useGridKeys). */
export const MissingCell = ({ what, ...cell }: { what: string } & ComponentProps<"td">) => (
  <td
    {...cell}
    className={cn(CELL, "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}
    style={MISSING_FILL}
    aria-label={`No ${what}`}
  />
);
