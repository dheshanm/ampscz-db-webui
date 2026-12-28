import { describe, expect, it } from "vitest";
import { EQUIVALENCE_TABLES, SOURCES } from "../medication-equivalents";

/**
 * What a reviewer is entitled to assume when the page says "Verified".
 *
 * Before the values were checked against the printed papers, six first-generation entries claimed
 * `verified` — "matches the source it cites, digit for digit" — against a Davis 1974 table that
 * prints different numbers for all six, and one of them cited a PMID belonging to a paper on
 * diuretics in liver cirrhosis. Nothing caught it because nothing could: the claim rested on no
 * recorded evidence. These tests make the claim cost something.
 */
const entries = EQUIVALENCE_TABLES.flatMap((t) => t.entries.map((e) => [t.id, e] as const));

/** Every check recorded anywhere: on a value in use, on a comparison value, on a pending candidate. */
const checks = EQUIVALENCE_TABLES.flatMap((t) => [
  ...t.entries.flatMap((e) => [
    ...(e.verified ? [[`${t.id}: ${e.drug}`, e.verified] as const] : []),
    ...(e.alternatives ?? []).flatMap((a) => (a.verified ? [[`${t.id}: ${e.drug} vs ${a.source}`, a.verified] as const] : [])),
  ]),
  ...t.pending.flatMap((q) => (q.verified ? [[`${t.id}: pending ${q.drug}`, q.verified] as const] : [])),
]);

describe("the record of what was checked", () => {
  it("backs every claim of a verified value with the source and page it was read from", () => {
    const unevidenced = entries.filter(([, e]) => e.status === "verified" && !e.verified);
    expect(unevidenced.map(([id, e]) => `${id}: ${e.drug}`)).toEqual([]);
  });

  it("cites a real source for each check", () => {
    for (const [where, v] of checks) expect(SOURCES[v.source], where).toBeDefined();
  });

  it("records a locus precise enough to turn to, and the date it was read", () => {
    for (const [where, v] of checks) {
      // A bare source name is not a locus: a reviewer needs the table or page within it.
      expect(v.locus.length, where).toBeGreaterThan(6);
      expect(v.date, where).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(v.date)), where).toBe(false);
    }
  });

  it("backs every comparison value shown beside a dose, so an unchecked one reads as unchecked", () => {
    const unevidenced = EQUIVALENCE_TABLES.flatMap((t) =>
      t.entries.flatMap((e) => (e.alternatives ?? []).filter((a) => !a.verified).map((a) => `${t.id}: ${e.drug} vs ${a.source}`)),
    );
    expect(unevidenced).toEqual([]);
  });

  it("names an ATC code wherever a value came from the WHO index, since it has no page", () => {
    for (const [where, v] of checks) if (v.source === "who_ddd") expect(v.atc, where).toMatch(/^[A-Z]\d{2}[A-Z]{2}\d{2}$/);
  });

  it("gives every entry a source that exists, verified or not", () => {
    for (const [id, e] of entries) expect(SOURCES[e.source], `${id}: ${e.drug}`).toBeDefined();
    for (const t of EQUIVALENCE_TABLES)
      for (const p of t.pending) if (p.source) expect(SOURCES[p.source], `${t.id}: ${p.drug}`).toBeDefined();
  });

  it("points every alternative at a source that exists", () => {
    for (const [id, e] of entries)
      for (const a of e.alternatives ?? []) expect(SOURCES[a.source], `${id}: ${e.drug}`).toBeDefined();
  });
});
