"use client";

import type { ReactNode } from "react";
import { FieldLink } from "@/components/form-view/field-link";
import { TooltipCard } from "@/components/tooltip-card";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { useGridKeys } from "./use-grid-keys";

export interface RatingCell {
  /** Variable that the cell leads to. */
  field: string;
  /** The rating in words. */
  text: string;
  mark: ReactNode;
}

export interface RatingGridRow {
  key: string;
  label: string;
  /** Second part of the row's name, muted. */
  period?: string;
  cells: (RatingCell | null)[];
  total: ReactNode;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** Rows × rated items of one form, a mark per rating. The caller brings the marks, so any scale works. */
export function RatingGrid({
  label,
  columns,
  rows,
  totalLabel,
}: {
  label: string;
  columns: { short: string; label: string }[];
  rows: RatingGridRow[];
  totalLabel: string;
}) {
  const { table, move, cellProps } = useGridKeys(rows.length, columns.length);
  return (
    <div className="overflow-x-auto">
      <table ref={table} role="grid" aria-label={label} onKeyDown={move} className="border-separate border-spacing-0 text-xs">
        <thead>
          <tr className="text-[11px] text-muted-foreground">
            <th className="sticky left-0 z-10 bg-background" />
            {columns.map((c) => (
              <th key={c.label} scope="col" title={c.label} className="min-w-16 px-1 pb-1 text-center font-normal">
                {c.short}
              </th>
            ))}
            <th scope="col" className="px-2 pb-1 text-left font-normal">
              {totalLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.key} className="group">
              <th
                scope="row"
                className="sticky left-0 z-10 border-t bg-background py-1 pr-3 text-left font-normal whitespace-nowrap"
              >
                {r.label}
                {r.period && <span className="text-muted-foreground"> · {r.period}</span>}
              </th>
              {columns.map((c, j) => {
                const cell = r.cells[j];
                return (
                  <td key={c.label} className="border-t p-0 text-center">
                    {cell ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <FieldLink
                            field={cell.field}
                            aria-label={`${r.label}, ${c.label}: ${cell.text}`}
                            className={`flex h-7 items-center justify-center rounded-sm hover:bg-muted ${FOCUS}`}
                            {...cellProps(i, j)}
                          >
                            {cell.mark}
                          </FieldLink>
                        </TooltipTrigger>
                        <TooltipCard className="space-y-0.5">
                          <div className="font-medium">
                            {r.label}
                            {r.period && ` · ${r.period}`}
                          </div>
                          <div>
                            {c.label}: {cell.text}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">{cell.field}</div>
                        </TooltipCard>
                      </Tooltip>
                    ) : (
                      <span
                        {...cellProps(i, j)}
                        title="Not assessed"
                        aria-label={`${r.label}, ${c.label}: not assessed`}
                        className={`flex h-7 items-center justify-center rounded-sm text-muted-foreground/60 ${FOCUS}`}
                      >
                        ·
                      </span>
                    )}
                  </td>
                );
              })}
              <td className="border-t px-2 whitespace-nowrap tabular-nums">{r.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
