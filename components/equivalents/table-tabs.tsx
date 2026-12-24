"use client";

import { useSearchParams } from "next/navigation";
import { ClassSwatch } from "@/components/class-swatch";
import Link from "@/components/nav/app-link";
import { EQUIVALENCE_TABLES, tableDisplay } from "@/lib/medication-equivalents";
import { cn } from "@/lib/utils";

/** What stays when switching tables: a reviewer going through all of them keeps the same filter. */
const KEPT = ["status", "taken", "sort"];

/** One tab per table. Same look as the views of a subject. */
export function TableTabs({ active }: { active: string }) {
  const sp = useSearchParams();
  const href = (id: string) => {
    const p = new URLSearchParams({ table: id });
    for (const k of KEPT) if (sp.get(k)) p.set(k, sp.get(k)!);
    return `/equivalents?${p}`;
  };
  return (
    <nav aria-label="Equivalence tables" className="flex gap-1 overflow-x-auto border-b">
      {EQUIVALENCE_TABLES.map((t) => {
        const { group, name } = tableDisplay(t);
        const defects = t.entries.filter((e) => e.status === "defect").length;
        return (
          <Link
            key={t.id}
            href={href(t.id)}
            scroll={false}
            aria-current={t.id === active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-1.5 text-sm",
              t.id === active ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <ClassSwatch medClass={t.medClass} />
            {group} <span className="font-normal text-muted-foreground">{name}</span>
            {defects > 0 && (
              <span
                className="rounded-full bg-destructive/10 px-1.5 text-xs font-medium text-destructive tabular-nums dark:bg-destructive/20"
                title={`${defects} known ${defects === 1 ? "defect" : "defects"}`}
              >
                {defects}
                <span className="sr-only"> known {defects === 1 ? "defect" : "defects"}</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
