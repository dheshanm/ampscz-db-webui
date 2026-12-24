import { Fragment } from "react";
import { Citation, SourceName } from "@/components/equivalents/citation";
import { StatusBadge } from "@/components/equivalents/status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EquivalenceEntry, EquivalenceStatus, EquivalenceTable } from "@/lib/medication-equivalents";
import { cn } from "@/lib/utils";

/** Trailing zeros carry no information here and make a column harder to scan. */
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(6))));

/** Every alternative source cited anywhere in this table, so each gets a column. */
function alternativeSources(entries: EquivalenceEntry[]): string[] {
  const seen = new Set<string>();
  for (const e of entries) for (const a of e.alternatives ?? []) seen.add(a.source);
  return [...seen];
}

function Rows({ entries, altSources }: { entries: EquivalenceEntry[]; altSources: string[] }) {
  return entries.map((e) => {
    const alts = new Map((e.alternatives ?? []).map((a) => [a.source, a.value]));
    return (
      <Fragment key={e.key}>
        <TableRow className={cn(e.note && "border-b-0")}>
          <TableCell className="font-mono text-xs text-muted-foreground">{e.key}</TableCell>
          <TableCell className="font-medium">{e.drug}</TableCell>
          <TableCell className="text-right font-mono tabular-nums">{fmt(e.value)}</TableCell>
          <TableCell className="text-xs text-muted-foreground">
            <SourceName id={e.source} />
          </TableCell>
          <TableCell>
            <StatusBadge status={e.status} />
          </TableCell>
          {altSources.map((s) => {
            const v = alts.get(s);
            return (
              <TableCell key={s} className="text-right font-mono text-xs tabular-nums">
                {v === undefined ? (
                  <span className="text-muted-foreground/40">—</span>
                ) : (
                  <span className={cn(v !== e.value && "text-amber-700 dark:text-amber-400")}>{fmt(v)}</span>
                )}
              </TableCell>
            );
          })}
        </TableRow>
        {e.note && (
          // The note sits in the flow rather than in a tooltip: it is the argument for the value, it
          // is often several sentences, and this page is meant to be read and printed.
          <TableRow className="hover:bg-transparent">
            <TableCell />
            <TableCell colSpan={4 + altSources.length} className="whitespace-normal pt-0 text-xs text-muted-foreground">
              <div className="max-w-5xl">{e.note}</div>
            </TableCell>
          </TableRow>
        )}
      </Fragment>
    );
  });
}

export function TableCard({ table, show }: { table: EquivalenceTable; show: Set<EquivalenceStatus> }) {
  const entries = table.entries.filter((e) => show.has(e.status));
  const altSources = alternativeSources(table.entries);
  const hidden = table.entries.length - entries.length;

  return (
    <section id={table.id} className="scroll-mt-16 space-y-3">
      <header className="space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-lg font-semibold tracking-tight">{table.label}</h2>
          <span className="text-sm text-muted-foreground">{table.unit}</span>
        </div>
        <dl className="grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
          <div>
            <dt className="inline font-medium text-foreground/70">Anchor: </dt>
            <dd className="inline text-muted-foreground">{table.anchor}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-foreground/70">Applied as: </dt>
            <dd className="inline font-mono text-muted-foreground">{table.formula}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-foreground/70">Each value is: </dt>
            <dd className="inline text-muted-foreground">{table.valueMeaning}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-foreground/70">Looked up by: </dt>
            <dd className="inline text-muted-foreground">
              {table.keyedBy === "med_id" ? "REDCap med_id" : "drug name"}
              {table.keyRule && <span className="ml-1 font-mono">{table.keyRule}</span>}
            </dd>
          </div>
        </dl>
        <p className="max-w-prose text-xs text-muted-foreground">{table.provenance}</p>
        {table.scopeQuestion && (
          <p className="max-w-prose rounded-md border border-amber-500/30 bg-amber-500/5 p-2 text-xs text-amber-700 dark:text-amber-400">
            <span className="font-medium">Open scope question: </span>
            {table.scopeQuestion}
          </p>
        )}
      </header>

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Key</TableHead>
              <TableHead>Drug</TableHead>
              <TableHead className="text-right">In use</TableHead>
              <TableHead>Source</TableHead>
              <TableHead className="w-24">Status</TableHead>
              {altSources.map((s) => (
                <TableHead key={s} className="text-right text-xs font-normal">
                  <SourceName id={s} />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5 + altSources.length} className="text-center text-sm text-muted-foreground">
                  No entries with the selected statuses.
                </TableCell>
              </TableRow>
            ) : (
              <Rows entries={entries} altSources={altSources} />
            )}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        {entries.length} of {table.entries.length} entries shown
        {hidden > 0 && ` (${hidden} hidden by the status filter)`}. A value in amber in a comparison column differs from the one
        in use.
      </p>

      <Sources table={table} />
    </section>
  );
}

/** Every source this table draws on, cited once, including the ones used only for comparison. */
function Sources({ table }: { table: EquivalenceTable }) {
  const ids = new Set<string>();
  for (const e of table.entries) {
    ids.add(e.source);
    for (const a of e.alternatives ?? []) ids.add(a.source);
  }
  for (const p of table.pending) if (p.source) ids.add(p.source);
  return (
    <details className="rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-medium">Sources cited in this table ({ids.size})</summary>
      <div className="mt-3 space-y-3">
        {[...ids].map((id) => (
          <Citation key={id} id={id} />
        ))}
      </div>
    </details>
  );
}
