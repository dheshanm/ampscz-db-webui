import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getDictionaryFormOrder, getFormFields } from "@/lib/dictionary";
import { humanize } from "@/lib/format";
import { getFormsSummary } from "@/lib/queries/forms";

export const metadata: Metadata = { title: "Forms" };

export default function FormsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Forms</h1>
        <p className="text-sm text-muted-foreground">Instruments in the data dictionary and how many records each has.</p>
      </div>
      <Suspense fallback={<Skeleton className="h-[60vh] w-full" />}>
        <FormsContent />
      </Suspense>
    </div>
  );
}

async function FormsContent() {
  await connection();
  const [summary, order] = await Promise.all([getFormsSummary(), getDictionaryFormOrder()]);
  const byForm = new Map(summary.map((s) => [s.form, s]));
  const forms = [...new Set([...order, ...summary.map((s) => s.form)])].filter((f) => f !== "uncategorized");
  const fieldCounts = await Promise.all(
    forms.map(async (f) => (await getFormFields(f)).filter((x) => x.type !== "descriptive").length),
  );

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Form</th>
            <th className="px-3 py-2 text-right font-medium">Variables</th>
            <th className="px-3 py-2 text-right font-medium">Records</th>
            <th className="px-3 py-2 text-right font-medium">Subjects</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {forms.map((f, i) => {
            const s = byForm.get(f);
            return (
              <tr key={f} className="hover:bg-muted/40">
                <td className="px-3 py-1.5">
                  <Link href={`/forms/${f}`} className="hover:underline">
                    {humanize(f)}
                  </Link>{" "}
                  <code className="text-xs text-muted-foreground">{f}</code>
                </td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums">{fieldCounts[i] || "—"}</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums">{s?.nRecords.toLocaleString() ?? 0}</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums">{s?.nSubjects.toLocaleString() ?? 0}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
