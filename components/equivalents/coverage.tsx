import { SourceName } from "@/components/equivalents/citation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EquivalenceTable } from "@/lib/medication-equivalents";

/**
 * What the tables do NOT cover. Two different things, kept apart on purpose:
 *
 * - `pending`: the drug belongs in the measure but no factor is agreed. Exposure is NA today.
 * - `excluded`: the drug is deliberately out, with a reason, so the absence reads as a decision
 *   rather than an oversight. This is the list that would have caught Cobenfy and Asimtufii
 *   arriving in the cohort unfactored.
 */
export function CoveragePanel({ tables }: { tables: readonly EquivalenceTable[] }) {
  const pending = tables.flatMap((t) => t.pending.map((p) => ({ ...p, table: t })));
  const excluded = tables.flatMap((t) => t.excluded.map((e) => ({ ...e, table: t })));

  return (
    <section id="coverage" className="scroll-mt-16 space-y-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Coverage</h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          Drugs in the REDCap dictionary that no factor covers. A drug here contributes nothing to its class&rsquo;s cumulative
          exposure: the measure reads NA, with &ldquo;no dose equivalent for this drug&rdquo; as the reason.
        </p>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">
          Awaiting a factor <span className="font-normal text-muted-foreground">({pending.length})</span>
        </h3>
        <p className="max-w-prose text-xs text-muted-foreground">
          A candidate value is a proposal from the literature, not something in use. Nothing here affects any number today.
        </p>
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Key</TableHead>
                <TableHead>Drug</TableHead>
                <TableHead>Table</TableHead>
                <TableHead className="text-right">Candidate</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Why it is not in use</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pending.map((p) => (
                <TableRow key={`${p.table.id}-${p.key}`}>
                  <TableCell className="font-mono text-xs text-muted-foreground">{p.key === p.drug ? "" : p.key}</TableCell>
                  <TableCell className="font-medium">{p.drug}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{p.table.shortLabel}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {p.candidate ?? <span className="text-muted-foreground/40">none</span>}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {p.source ? <SourceName id={p.source} /> : <span className="text-muted-foreground/40">—</span>}
                  </TableCell>
                  <TableCell className="whitespace-normal text-xs text-muted-foreground">
                    <div className="max-w-prose">{p.reason}</div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">
          Deliberately excluded <span className="font-normal text-muted-foreground">({excluded.length})</span>
        </h3>
        <p className="max-w-prose text-xs text-muted-foreground">
          Left out on purpose. Recording the reason is what keeps a considered omission from looking like an oversight later.
        </p>
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Key</TableHead>
                <TableHead>Drug</TableHead>
                <TableHead>Table</TableHead>
                <TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {excluded.map((e) => (
                <TableRow key={`${e.table.id}-${e.key}`}>
                  <TableCell className="font-mono text-xs text-muted-foreground">{e.key === e.drug ? "" : e.key}</TableCell>
                  <TableCell className="font-medium">{e.drug}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{e.table.shortLabel}</TableCell>
                  <TableCell className="whitespace-normal text-xs text-muted-foreground">
                    <div className="max-w-prose">{e.reason}</div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </section>
  );
}
