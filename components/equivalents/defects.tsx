import { StatusBadge } from "@/components/equivalents/status";
import type { EquivalenceTable } from "@/lib/medication-equivalents";

/**
 * Everything marked `defect` across all tables, in one place.
 *
 * These are errors rather than disagreements, and they are held unchanged on purpose: correcting
 * them moves stored numbers, so they wait for sign-off and then all move together. The panel is
 * built from the data files, so a defect cannot be fixed in the JSON and left stale here.
 */
export function DefectsPanel({ tables }: { tables: readonly EquivalenceTable[] }) {
  const defects = tables.flatMap((t) => t.entries.filter((e) => e.status === "defect").map((e) => ({ ...e, table: t })));
  if (defects.length === 0) return null;

  return (
    <section id="defects" className="scroll-mt-16 space-y-3 rounded-md border border-destructive/30 bg-destructive/5 p-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">
          Known defects <span className="font-normal text-muted-foreground">({defects.length})</span>
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          Errors found in the audit, deliberately left in place. Each one changes a number when corrected, so they are held until
          the pharmacologist and PIs sign off and then applied together, rather than drifting in one at a time.
        </p>
      </div>
      <ul className="space-y-3">
        {defects.map((d) => (
          <li key={`${d.table.id}-${d.key}`} className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <StatusBadge status="defect" />
              <span className="font-medium">{d.drug}</span>
              <span className="font-mono text-xs text-muted-foreground">
                {d.table.shortLabel} · key {d.key} · in use {d.value}
              </span>
            </div>
            {d.note && <p className="max-w-prose text-xs text-muted-foreground">{d.note}</p>}
            {d.alternatives && d.alternatives.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Published alternatives:{" "}
                {d.alternatives.map((a, i) => (
                  <span key={a.source}>
                    {i > 0 && ", "}
                    <span className="font-mono">{a.value}</span>
                  </span>
                ))}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
