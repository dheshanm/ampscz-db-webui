import type { ReactNode } from "react";
import { ClassSwatch } from "@/components/class-swatch";
import { SourceName } from "@/components/equivalents/citation";
import { LINKED_ROW, ROW_SCROLL_MARGIN, rowId } from "@/components/equivalents/row-id";
import { SubjectCount } from "@/components/equivalents/subject-count";
import { splitDrugName, type TableUsage, type Usage } from "@/lib/equivalents-usage";
import { type EquivalenceTable, tableDisplay } from "@/lib/medication-equivalents";
import { classFamily } from "@/lib/medications";
import { cn } from "@/lib/utils";

interface Row extends Usage {
  id: string;
  drug: string;
  /** null: nobody takes it, so the data don't tell. */
  medClass: string | null;
  candidate?: number | null;
  source?: string;
  reason: ReactNode;
}

interface Group {
  title: string;
  about: string;
  rows: Row[];
}

const byUse = (a: Row, b: Row) => b.subjects - a.subjects || a.drug.localeCompare(b.drug);

/**
 * The drugs without a value, by why they have none. The first group isn't written down anywhere: it
 * is what the cohort takes and the table doesn't mention, so a new drug can't go unnoticed.
 * `linked`: key of the drug that the URL points to.
 */
export function WithoutValue({ table, usage, linked }: { table: EquivalenceTable; usage: TableUsage; linked?: string }) {
  const used = (key: string | number) => usage.drugs[String(key)];
  const groups: Group[] = [
    {
      title: "Not listed",
      about: "Taken in the cohort, but the table doesn’t say why there is no value.",
      rows: usage.unlisted.map((d) => ({
        ...d,
        id: String(d.medId),
        medClass: table.medClass,
        drug: d.nameUnknown ? "Name unknown" : d.drug,
        reason: d.nameUnknown
          ? "The name of the drug was not recorded, so it can’t have a value."
          : "Needs a value, or a reason to leave it out.",
      })),
    },
    {
      title: "Awaiting a value",
      about: "Belongs in the table, but no value is agreed. A candidate is a proposal and is not used.",
      rows: table.pending.map((p) => ({ ...p, ...used(p.key), id: String(p.key), medClass: table.medClass })).sort(byUse),
    },
    {
      title: "Deliberately excluded",
      about: "Left out on purpose. Counted in any medication class, as some belong to another one.",
      rows: table.excluded
        .map((e) => ({ ...e, ...used(e.key), id: String(e.key), medClass: usage.excludedClass[String(e.key)] ?? null }))
        .sort(byUse),
    },
  ].filter((g) => g.rows.length > 0);
  if (groups.length === 0) return null;

  return (
    <section id="without-value" className="scroll-mt-25 space-y-2">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Drugs without a value</h2>
        {tableDisplay(table).usedBy && (
          <p className="max-w-prose text-sm text-muted-foreground">
            A cumulative dose that includes one of these drugs is NA, as part of it is unknown.
          </p>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs whitespace-nowrap text-muted-foreground [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium">
            <tr>
              <th>Drug</th>
              <th className="text-right">Subjects</th>
              <th className="text-right">Entries</th>
              <th className="text-right">Candidate</th>
              <th>Source</th>
              <th className="w-1/2">Reason</th>
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.title}>
              <tr className="border-t bg-muted/40">
                <th colSpan={6} scope="rowgroup" className="px-3 py-1.5 text-left text-xs font-normal text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {g.title} ({g.rows.length})
                  </span>{" "}
                  · {g.about}
                </th>
              </tr>
              {g.rows.map((r) => (
                <DrugRow key={r.id} row={r} tableClass={table.medClass} linked={r.id === linked} />
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}

function DrugRow({ row, tableClass, linked }: { row: Row; tableClass: string; linked: boolean }) {
  const family = row.medClass === null ? null : classFamily(row.medClass);
  const { name, brands } = splitDrugName(row.drug);
  const count = (n: number) => (
    <td className={cn("px-3 py-1.5 text-right font-mono tabular-nums", n === 0 && "text-muted-foreground/60")}>
      {n.toLocaleString("en-US")}
    </td>
  );
  return (
    <tr id={rowId(row.id)} className={cn("border-t align-baseline", ROW_SCROLL_MARGIN, linked && LINKED_ROW)}>
      <td className="px-3 py-1.5">
        <span className="flex items-start gap-2">
          {row.medClass === null ? (
            <span className="mt-1.5 size-2 shrink-0" />
          ) : (
            <ClassSwatch medClass={row.medClass} className="mt-1.5" />
          )}
          <span>
            <span className="font-medium">{name}</span>
            {brands && <span className="ml-1.5 text-xs text-muted-foreground">{brands}</span>}
            {/* Says why the color differs from the rest of the table. */}
            {family && family.key !== classFamily(tableClass).key && (
              <span className="block text-xs whitespace-nowrap text-muted-foreground">{family.label}</span>
            )}
          </span>
        </span>
      </td>
      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
        <SubjectCount id={row.id} name={name} n={row.subjects} />
      </td>
      {count(row.entries)}
      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
        {row.candidate?.toLocaleString("en-US") ?? <span className="text-muted-foreground/60">—</span>}
      </td>
      <td className="px-3 py-1.5 text-xs whitespace-nowrap text-muted-foreground">
        {row.source ? <SourceName id={row.source} /> : "—"}
      </td>
      <td className="px-3 py-1.5 text-xs text-muted-foreground">
        <div className="max-w-prose">{row.reason}</div>
      </td>
    </tr>
  );
}
