import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { EquivalenceStatus } from "@/lib/medication-equivalents";

/**
 * What each status means, in the reviewer's terms. The colour of a status pill carries one meaning:
 * how much a value needs a human decision. The dots are the medication classes, see ClassSwatch.
 */
export const STATUS_META: Record<EquivalenceStatus, { label: string; blurb: string; className: string }> = {
  defect: {
    label: "Defect",
    blurb: "A known error — a swap, a wrong key, a typo. Held unchanged so every number moves at one reviewed moment.",
    className: "bg-destructive/10 text-destructive dark:bg-destructive/20",
  },
  disputed: {
    label: "Disputed",
    blurb: "Published sources disagree. Someone has to choose; this is not a mistake to correct.",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  unsourced: {
    label: "Unsourced",
    blurb: "No published source was found for this value.",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  outlier: {
    label: "Outlier",
    blurb: "Matches the source it cites, but that source disagrees with current consensus.",
    className: "bg-muted text-muted-foreground",
  },
  verified: {
    label: "Verified",
    blurb: "Matches the source it cites, digit for digit.",
    className: "bg-transparent text-muted-foreground border-border",
  },
};

/** The order a reviewer wants: what needs a decision first, settled values last. */
export const STATUS_ORDER: EquivalenceStatus[] = ["defect", "disputed", "unsourced", "outlier", "verified"];

/**
 * `?status=defect,disputed` -> the statuses to show. Empty means all of them, which is also what
 * anything unrecognised gives, so a truncated link degrades to the full table.
 */
export function parseStatuses(raw: string | null | undefined): EquivalenceStatus[] {
  const wanted = (raw ?? "").split(",").map((s) => s.trim());
  return STATUS_ORDER.filter((s) => wanted.includes(s));
}

export function StatusBadge({ status, className }: { status: EquivalenceStatus; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <Badge variant="outline" className={cn("border-transparent", meta.className, className)} title={meta.blurb}>
      {meta.label}
    </Badge>
  );
}

/** Spells out the badges, so no colour on the page is left unexplained. */
export function StatusLegend() {
  return (
    <dl className="grid gap-y-1.5 text-xs">
      {STATUS_ORDER.map((status) => (
        <div key={status} className="flex items-start gap-2">
          <dt className="w-20 shrink-0">
            <StatusBadge status={status} />
          </dt>
          <dd className="pt-0.5 text-muted-foreground">{STATUS_META[status].blurb}</dd>
        </div>
      ))}
    </dl>
  );
}
