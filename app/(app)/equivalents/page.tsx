import type { Metadata } from "next";
import { Suspense } from "react";
import { JumpToRow } from "@/components/equivalents/linked-row";
import { Sources } from "@/components/equivalents/sources";
import { SubjectsList } from "@/components/equivalents/subjects-list";
import { SubjectsSheet } from "@/components/equivalents/subjects-sheet";
import { TableSummary } from "@/components/equivalents/summary";
import { TableTabs } from "@/components/equivalents/table-tabs";
import { ValuesTable } from "@/components/equivalents/values-table";
import { WithoutValue } from "@/components/equivalents/without-value";
import { Reveal } from "@/components/reveal";
import { EquivalentsSkeleton, RecordsSkeleton } from "@/components/skeletons";
import { splitDrugName, tableUsage, type TableUsage } from "@/lib/equivalents-usage";
import { EQUIVALENCE_TABLES, type EquivalenceTable } from "@/lib/medication-equivalents";
import { getMedicationUsage } from "@/lib/queries/equivalents";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Dose equivalents" };

/** The equivalence tables, as the record for review. The values come from the JSON data files, the counts from the database. */
export default function EquivalentsPage({ searchParams }: PageProps<"/equivalents">) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dose equivalents</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          The values the pipeline and this site convert doses with, where each comes from, and how many subjects take the drug.
          Click a drug for its notes and what other sources say, or its number of subjects for the list.
        </p>
      </div>
      <Reveal fallback={<EquivalentsSkeleton />}>
        <EquivalentsContent searchParams={searchParams} />
      </Reveal>
    </div>
  );
}

async function EquivalentsContent({ searchParams }: Pick<PageProps<"/equivalents">, "searchParams">) {
  await requireUser();
  const sp = await searchParams;
  const table = EQUIVALENCE_TABLES.find((t) => t.id === sp.table) ?? EQUIVALENCE_TABLES[0];
  const drug = typeof sp.drug === "string" ? sp.drug : undefined;
  const row = typeof sp.row === "string" ? sp.row : undefined;
  const usage = tableUsage(table, await getMedicationUsage());
  const hasRow = row !== undefined && (Object.hasOwn(usage.drugs, row) || usage.unlisted.some((d) => String(d.medId) === row));

  return (
    <div className="max-w-[100rem] space-y-4">
      <TableTabs active={table.id} />
      {row && !hasRow && (
        <p role="status" className="text-sm text-muted-foreground">
          This table has no drug “{row}”.
        </p>
      )}
      <TableSummary table={table} usage={usage} />
      {/* The key starts another table with its rows collapsed. */}
      <ValuesTable key={table.id} tableId={table.id} usage={usage.drugs} linked={row} />
      <WithoutValue table={table} usage={usage} linked={row} />
      <Sources table={table} />
      {row && hasRow && <JumpToRow tableId={table.id} row={row} />}
      {drug && <Subjects table={table} usage={usage} drug={drug} />}
    </div>
  );
}

/** The list of subjects taking one drug. */
function Subjects({ table, usage, drug }: { table: EquivalenceTable; usage: TableUsage; drug: string }) {
  const listed = [...table.entries, ...table.pending, ...table.excluded].find((e) => String(e.key) === drug);
  const unlisted = usage.unlisted.find((d) => String(d.medId) === drug);
  const count = usage.drugs[drug] ?? unlisted;
  const raw = listed?.drug ?? unlisted?.drug;
  const name = unlisted?.nameUnknown ? "Name unknown" : raw && splitDrugName(raw).name;
  const excluded = table.excluded.some((e) => String(e.key) === drug);
  const n = count?.subjects ?? 0;
  return (
    <SubjectsSheet
      drug={drug}
      name={name ?? "Unknown drug"}
      medClass={excluded ? (usage.excludedClass[drug] ?? null) : name ? table.medClass : null}
      description={
        !name
          ? `This table has no drug “${drug}”.`
          : count && n > 0
            ? `${n.toLocaleString("en-US")} ${n === 1 ? "subject" : "subjects"}, ${count.entries.toLocaleString("en-US")} ${count.entries === 1 ? "entry" : "entries"}. A subject’s ID opens their medications.`
            : "No subject has an entry of this drug."
      }
    >
      {n > 0 && (
        <Suspense key={`${table.id}|${drug}`} fallback={<RecordsSkeleton />}>
          <SubjectsList table={table} drug={drug} />
        </Suspense>
      )}
    </SubjectsSheet>
  );
}
