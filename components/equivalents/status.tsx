import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { EquivalenceStatus } from "@/lib/medication-equivalents";

/**
 * What each status means, in the reviewer's terms. The colour is the only colour on the page and it
 * carries one meaning: how much a value needs a human decision. Nothing is coloured for decoration,
 * and the legend below spells each one out rather than leaving the reader to infer it.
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
 * `?status=defect,disputed` -> the statuses to show. Anything unrecognised falls back to all of them,
 * so a hand-edited or truncated link degrades to the full table rather than an empty one.
 *
 * This lives here rather than beside the filter component because the page is a server component and
 * must parse the URL itself; anything exported from a "use client" module is a client reference and
 * cannot be called on the server.
 */
export function parseStatuses(raw: string | null | undefined): EquivalenceStatus[] {
  if (!raw) return [...STATUS_ORDER];
  const wanted = raw
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is EquivalenceStatus => (STATUS_ORDER as string[]).includes(s));
  return wanted.length > 0 ? wanted : [...STATUS_ORDER];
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
export function StatusLegend({ counts }: { counts: Record<EquivalenceStatus, number> }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
      {STATUS_ORDER.map((status) => (
        <div key={status} className="flex items-start gap-2">
          <dt className="shrink-0">
            <StatusBadge status={status} />
          </dt>
          <dd className="text-muted-foreground">
            {STATUS_META[status].blurb}
            <span className="ml-1 whitespace-nowrap text-foreground/70">({counts[status]})</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
