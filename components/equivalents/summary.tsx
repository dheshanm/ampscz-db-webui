import type { ReactNode } from "react";
import { ClassSwatch } from "@/components/class-swatch";
import { ShowDefects } from "@/components/equivalents/show-defects";
import { StatusLegend } from "@/components/equivalents/status";
import type { TableUsage } from "@/lib/equivalents-usage";
import { type EquivalenceTable, tableDisplay } from "@/lib/medication-equivalents";

const subjects = (n: number) => `${n.toLocaleString()} ${n === 1 ? "subject" : "subjects"}`;

/** What the table is, how much of the cohort it covers, and what is wrong with it. */
export function TableSummary({ table, usage }: { table: EquivalenceTable; usage: TableUsage }) {
  const { noun, usedBy, webOnly } = tableDisplay(table);
  const defects = table.entries.filter((e) => e.status === "defect").length;
  return (
    <header className="max-w-4xl space-y-3 text-sm">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <ClassSwatch medClass={table.medClass} className="size-2.5" />
          {table.label}
        </h2>
        <p className="text-muted-foreground">
          Converts to {table.unit}: <code className="text-xs text-foreground">{table.formula}</code>
        </p>
      </div>

      <ul className="list-disc space-y-1 pl-4 marker:text-muted-foreground/50">
        <li>
          <Strong>{subjects(usage.classSubjects)}</Strong> {usage.classSubjects === 1 ? "has" : "have"} {noun} entry;{" "}
          <Strong>{usage.withoutValue.toLocaleString()}</Strong> of them {usage.withoutValue === 1 ? "has" : "have"} at least one{" "}
          <a href="#without-value" className="underline underline-offset-2 hover:text-muted-foreground">
            drug without a value
          </a>
          .
        </li>
        {defects > 0 && (
          <li>
            <Strong>
              {defects} known {defects === 1 ? "defect" : "defects"}
            </Strong>
            , affecting {usage.byStatus.defect === 0 ? "no subject today" : subjects(usage.byStatus.defect)}. Left in place until
            sign-off, then corrected together. <ShowDefects />
          </li>
        )}
        <li>
          {usedBy && webOnly ? (
            <>
              Used for the {usedBy} on the Medications tab. Computed in the web UI only, not in{" "}
              <code className="text-xs">medication_derived</code>.
            </>
          ) : usedBy ? (
            <>
              Used for <code className="text-xs">{usedBy}</code>.
            </>
          ) : (
            <>
              <Strong>Not used yet:</Strong> no measure is computed with this table, so its values affect nothing today.
            </>
          )}
        </li>
      </ul>

      {table.scopeQuestion && (
        <p className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs">
          <span className="font-medium text-amber-700 dark:text-amber-400">Open question: </span>
          {table.scopeQuestion}
        </p>
      )}

      <div className="flex flex-wrap items-start gap-x-6 gap-y-2 text-xs">
        <Disclosure title="About this table">
          <dl className="space-y-1.5">
            <Fact term="Anchor">{table.anchor}</Fact>
            <Fact term="Each value is">{table.valueMeaning}</Fact>
            <Fact term="Looked up by">
              {table.keyedBy === "med_id" ? "REDCap med_id" : "first word of the generic name"}, for medications classed{" "}
              {table.medClass}
            </Fact>
            <Fact term="Provenance">{table.provenance}</Fact>
          </dl>
        </Disclosure>
        <Disclosure title="What the statuses mean">
          <StatusLegend />
        </Disclosure>
      </div>
    </header>
  );
}

const Strong = ({ children }: { children: ReactNode }) => <span className="font-medium tabular-nums">{children}</span>;

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="open:w-full">
      <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">{title}</summary>
      <div className="mt-2 rounded-md border bg-muted/30 p-3">{children}</div>
    </details>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-3 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}
