import type { Alternative, EquivalenceEntry } from "./medication-equivalents";

/** The published values besides the one in use. The data lists the source in use again for some drugs. */
export const otherSources = (entry: EquivalenceEntry): Alternative[] =>
  (entry.alternatives ?? []).filter((a) => a.source !== entry.source || a.value !== entry.value);

/**
 * Whether the source an entry cites can be credited with its value. Not if no source was found, or if
 * the same source is listed with another value: the one in use was then altered, or slipped, on the way.
 */
export const publishesValue = (entry: EquivalenceEntry): boolean =>
  entry.status !== "unsourced" && !otherSources(entry).some((a) => a.source === entry.source);
