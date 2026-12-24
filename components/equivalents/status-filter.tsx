"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { parseStatuses, STATUS_META, STATUS_ORDER } from "@/components/equivalents/status";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { EquivalenceStatus } from "@/lib/medication-equivalents";
import { cn } from "@/lib/utils";

/**
 * The filter lives in the URL so a reviewer can send "the rows I mean" as a link —
 * /equivalents?status=defect,disputed — rather than describing which switches to flip.
 */
export function StatusFilter({ counts }: { counts: Record<EquivalenceStatus, number> }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();
  const selected = parseStatuses(sp.get("status"));

  const set = (next: EquivalenceStatus[]) => {
    const params = new URLSearchParams(sp.toString());
    // All statuses selected is the default view, so leave the URL clean.
    if (next.length === 0 || next.length === STATUS_ORDER.length) params.delete("status");
    else params.set("status", next.join(","));
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  return (
    <div className="flex flex-wrap items-center gap-2" data-pending={pending || undefined}>
      <ToggleGroup
        type="multiple"
        size="sm"
        variant="outline"
        spacing={0}
        value={selected}
        onValueChange={(v) => set(v as EquivalenceStatus[])}
        aria-label="Filter by status"
      >
        {STATUS_ORDER.map((s) => (
          <ToggleGroupItem key={s} value={s} title={STATUS_META[s].blurb}>
            {STATUS_META[s].label}
            <span className="ml-1.5 tabular-nums text-muted-foreground">{counts[s]}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <button
        type="button"
        onClick={() => set(["defect", "disputed", "unsourced", "outlier"])}
        className={cn(
          "rounded-md border px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        )}
      >
        Needs a decision
      </button>
      {sp.get("status") && (
        <button
          type="button"
          onClick={() => set([])}
          className="rounded-md px-2 py-1 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          Show all
        </button>
      )}
    </div>
  );
}
