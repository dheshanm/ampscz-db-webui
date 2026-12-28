import { describe, expect, it } from "vitest";
import { EQUIVALENCE_TABLES, SOURCES } from "../medication-equivalents";

/**
 * The equivalence files are shared with other studies and sites, so their prose may describe the
 * drugs and the published sources, never our data: no subject counts, no cohort, no pipeline.
 * Those belong in docs/equivalents-review-questions.md; the page adds live subject counts itself.
 */
const STUDY_SPECIFIC =
  /\bsubjects?\b|\bcohort|\bCHR\b|AMP-?SCZ|NAPLS|ProNET|PRESCIENT|REDCap|\bmed_(id|name|class)\b|\bpipeline\b|\bweb UI\b|\bthis project\b/i;

const prose = [
  ...EQUIVALENCE_TABLES.flatMap((t) => [
    [`${t.id}: provenance`, t.provenance],
    [`${t.id}: scopeQuestion`, t.scopeQuestion],
    [`${t.id}: keyRule`, t.keyRule],
    ...t.entries.map((e) => [`${t.id}: ${e.drug}`, e.note]),
    ...[...t.pending, ...t.excluded].map((e) => [`${t.id}: ${e.drug}`, e.reason]),
  ]),
  ...Object.entries(SOURCES).flatMap(([id, s]) => [
    [`${id}: method`, s.method],
    [`${id}: caveat`, s.caveat],
  ]),
];

describe("the equivalence files stay shareable", () => {
  it("says nothing about our own study in any note, reason or caveat", () => {
    expect(prose.filter(([, text]) => text && STUDY_SPECIFIC.test(text))).toEqual([]);
  });
});
