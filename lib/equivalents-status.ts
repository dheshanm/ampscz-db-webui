import type { EquivalenceStatus } from "./medication-equivalents";

/** The order a reviewer wants: what needs a decision first, settled values last. */
export const STATUS_ORDER: EquivalenceStatus[] = ["defect", "disputed", "unsourced", "outlier", "verified"];

/** In the URL when nothing is ticked. No parameter at all is the default: everything is. */
const NOTHING = "none";

/**
 * `?status=defect,disputed` -> the ticked statuses, which are the ones shown. Without the parameter,
 * or with nothing recognised in it, all of them: a truncated link degrades to the full table.
 */
export function parseStatuses(raw: string | null | undefined): EquivalenceStatus[] {
  if (raw === NOTHING) return [];
  const wanted = (raw ?? "").split(",").map((s) => s.trim());
  const known = STATUS_ORDER.filter((s) => wanted.includes(s));
  return known.length > 0 ? known : STATUS_ORDER;
}

/** The reverse, `null` for no parameter. */
export function formatStatuses(ticked: readonly string[]): string | null {
  const known = STATUS_ORDER.filter((s) => ticked.includes(s));
  if (known.length === STATUS_ORDER.length) return null;
  return known.join(",") || NOTHING;
}
