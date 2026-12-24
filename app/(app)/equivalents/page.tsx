import type { Metadata } from "next";
import { Sources } from "@/components/equivalents/sources";
import { TableSummary } from "@/components/equivalents/summary";
import { TableTabs } from "@/components/equivalents/table-tabs";
import { ValuesTable } from "@/components/equivalents/values-table";
import { WithoutValue } from "@/components/equivalents/without-value";
import { Reveal } from "@/components/reveal";
import { EquivalentsSkeleton } from "@/components/skeletons";
import { tableUsage } from "@/lib/equivalents-usage";
import { EQUIVALENCE_TABLES } from "@/lib/medication-equivalents";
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
          The values that convert a dose to its equivalent, where each comes from, and how many subjects take the drug. These are
          the values the pipeline and this site compute with. Click a drug for its notes and what other sources say.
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
  const usage = tableUsage(table, await getMedicationUsage());

  return (
    <div className="max-w-[100rem] space-y-4">
      <TableTabs active={table.id} />
      <TableSummary table={table} usage={usage} />
      {/* The key starts another table with its rows collapsed. */}
      <ValuesTable key={table.id} tableId={table.id} usage={usage.drugs} />
      <WithoutValue table={table} usage={usage} />
      <Sources table={table} />
    </div>
  );
}
