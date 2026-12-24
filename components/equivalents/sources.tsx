import { Citation } from "@/components/equivalents/citation";
import type { EquivalenceTable } from "@/lib/medication-equivalents";

/** Every source the table draws on, cited once, including the ones used only for comparison. */
export function Sources({ table }: { table: EquivalenceTable }) {
  const ids = new Set<string>();
  for (const e of table.entries) {
    ids.add(e.source);
    for (const a of e.alternatives ?? []) ids.add(a.source);
  }
  for (const p of table.pending) if (p.source) ids.add(p.source);
  return (
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Sources cited in this table ({ids.size})</summary>
      <div className="mt-3 max-w-4xl space-y-3">
        {[...ids].map((id) => (
          <Citation key={id} id={id} />
        ))}
      </div>
    </details>
  );
}
