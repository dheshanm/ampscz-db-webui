"use client";

import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { ClassSwatch } from "@/components/class-swatch";
import Link from "@/components/nav/app-link";
import { EQUIVALENCE_TABLES, tableDisplay } from "@/lib/medication-equivalents";
import { cn } from "@/lib/utils";

/** What stays when switching tables: a reviewer going through all of them keeps the same filter. */
const KEPT = ["status", "taken", "sort"];

/**
 * One tab per table. Same look as the views of a subject, but always in sight: the tables are long.
 * The fixed height is part of the offsets of what sticks below (values-table.tsx) and of the scroll margins (row-id.ts).
 */
export function TableTabs({ active }: { active: string }) {
  const sp = useSearchParams();
  const nav = useRef<HTMLElement>(null);
  const clicked = useRef<string | null>(null);

  // A tab clicked further down shows its table from the start, not from the middle. Only after a click: "back" returns to where the reader was.
  useLayoutEffect(() => {
    const wasClicked = clicked.current === active;
    clicked.current = null;
    if (!wasClicked || !nav.current?.parentElement) return;
    // The tabs come first in their parent, so they are below its top only while they stick.
    const offset = nav.current.parentElement.getBoundingClientRect().top - nav.current.getBoundingClientRect().top;
    if (offset < 0) window.scrollBy({ top: offset, behavior: "instant" });
  }, [active]);

  const href = (id: string) => {
    const p = new URLSearchParams({ table: id });
    for (const k of KEPT) if (sp.get(k)) p.set(k, sp.get(k)!);
    return `/equivalents?${p}`;
  };
  return (
    <nav
      ref={nav}
      aria-label="Equivalence tables"
      className="sticky top-12 z-10 no-scrollbar flex h-9 gap-1 overflow-x-auto border-b bg-background"
    >
      {EQUIVALENCE_TABLES.map((t) => {
        const { group, name } = tableDisplay(t);
        const defects = t.entries.filter((e) => e.status === "defect").length;
        return (
          <Link
            key={t.id}
            href={href(t.id)}
            scroll={false}
            onNavigate={() => {
              clicked.current = t.id;
            }}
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
