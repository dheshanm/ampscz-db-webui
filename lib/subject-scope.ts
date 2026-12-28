/** Which subjects a list shows, and which come before and after one in it (pure). */
import type { Marks } from "./annotations/marks";
import type { SubjectSummary } from "./queries/subjects";
import type { Scope } from "./routes";

/** `marks` is only needed for `scope.mark`. Without it (they can't be read), nothing matches. */
export function scopeSubjects(subjects: SubjectSummary[], scope: Scope & { q?: string }, marks: Marks | null): SubjectSummary[] {
  const q = scope.q?.trim().toUpperCase();
  const marked = scope.mark && (scope.mark === "flagged" ? marks?.flags : marks?.featured);
  return subjects.filter(
    (s) =>
      (!scope.site || s.siteId === scope.site) &&
      (!scope.network || s.network === scope.network) &&
      (!scope.cohort || s.cohort === scope.cohort) &&
      (!scope.mark || !!marked?.[s.id]) &&
      (!q || s.id.includes(q)),
  );
}

export interface Neighbors {
  prev: string | null;
  next: string | null;
  /** Counted from 1. 0 = not in the list. */
  position: number;
  total: number;
}

/**
 * Neighbours of a subject in `list`, a part of `all` in the same order. The subject itself may not be
 * in the list: clearing the flag of one takes it off the flagged ones, and next must still go on from there.
 */
export function neighborsOf(id: string, all: { id: string }[], list: { id: string }[]): Neighbors {
  const place = new Map(all.map((s, i) => [s.id, i]));
  const here = place.get(id);
  if (here === undefined) return { prev: null, next: null, position: 0, total: list.length };
  const before = list.filter((s) => place.get(s.id)! < here);
  const after = list.find((s) => place.get(s.id)! > here);
  return {
    prev: before.at(-1)?.id ?? null,
    next: after?.id ?? null,
    position: list.some((s) => s.id === id) ? before.length + 1 : 0,
    total: list.length,
  };
}
