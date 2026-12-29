import type { JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { noteLine, noteToDoc, docToNote, MENTION_CHAR as M, splitMentions } from "../annotations/note-text";
import { type MedRow, toTimelineRows } from "../medications";
import { MIGRATIONS } from "../annotations/migrations";
import { pageLabel } from "../annotations/page-label";
import { keyToRow, rowToKey } from "../annotations/ref-rows";
import {
  entryKey,
  isAboutRow,
  matchedMember,
  matchSuggestions,
  medicationSuggestions,
  type RefKey,
  refId,
  suggestionFor,
} from "../annotations/refs";
import { annotationSchema } from "../annotations/schema-name";
import { type FlagRecord, repeats, type ThreadItem, type ThreadNote, toThread } from "../annotations/thread";
import { NOTE_MAX, noteInput, editInput, flagInput, isPageOf } from "../annotations/validate";
import type { SubjectSummary } from "../queries/subjects";
import {
  keepMedicationView,
  pickMed,
  pickMedEntry,
  pickScope,
  routes,
  scopeQuery,
  withNote,
  withoutScope,
  withScope,
} from "../routes";
import { neighborsOf, scopeSubjects } from "../subject-scope";

const SIGN_IN = {
  BETTER_AUTH_URL: "https://forms.example.org/",
  BETTER_AUTH_SECRET: "x".repeat(32),
  OIDC_DISCOVERY_URL: "https://id.example.org/.well-known/openid-configuration",
  OIDC_CLIENT_ID: "client",
  OIDC_CLIENT_SECRET: "secret",
};

describe("annotationSchema", () => {
  it("is the real one only in production with sign-in", () => {
    expect(annotationSchema({ ...SIGN_IN, NODE_ENV: "production" })).toBe("webui");
    expect(annotationSchema({ ...SIGN_IN, NODE_ENV: "development" })).toBe("webui_dev");
    expect(annotationSchema({ NODE_ENV: "development" })).toBe("webui_dev");
    expect(annotationSchema({ NODE_ENV: "production", AUTH_DISABLED: "true" })).toBe("webui_dev");
  });

  it("never falls back to a schema when sign-in is misconfigured", () => {
    expect(() => annotationSchema({ NODE_ENV: "production" })).toThrow(/not configured/);
  });
});

describe("migrations", () => {
  it("are numbered without gaps, because their names decide the order", () => {
    expect(Object.keys(MIGRATIONS).map((name) => Number(name.slice(0, 4)))).toEqual(Object.keys(MIGRATIONS).map((_, i) => i + 1));
  });
});

describe("isPageOf", () => {
  it("accepts pages of the subject only", () => {
    for (const p of ["/subjects/AB1", "/subjects/AB1?x=1", "/subjects/AB1/medications?from=2024-01-01"]) {
      expect(isPageOf("AB1", p), p).toBe(true);
    }
    const bad = [
      "/subjects/AB12",
      "/subjects/AB1/../AB2",
      "/subjects",
      "https://evil.example/subjects/AB1",
      "//evil.example",
      "",
    ];
    for (const p of bad) expect(isPageOf("AB1", p), p).toBe(false);
  });
});

describe("flagInput", () => {
  const input = { subjectId: "AB1", note: null, path: "/subjects/AB1" };
  const ok = (over: object) => flagInput.safeParse({ ...input, ...over }).success;
  it("needs no note, but a valid one if there is one", () => {
    expect(ok({})).toBe(true);
    expect(flagInput.parse({ ...input, note: { body: "  Dose changes ", refs: [] } }).note?.body).toBe("Dose changes");
    expect(ok({ note: { body: "  ", refs: [] } })).toBe(false);
    expect(ok({ note: { body: "x".repeat(NOTE_MAX + 1), refs: [] } })).toBe(false);
    expect(ok({ note: { body: `see ${M}`, refs: [] } })).toBe(false);
    expect(ok({ note: { body: `see ${M}`, refs: [{ kind: "drug", medId: 1 }] } })).toBe(true);
    expect(ok({ path: "/subjects/AB2" })).toBe(false);
  });
});

describe("noteLine", () => {
  it("is one line, with the names of the mentions", () => {
    expect(noteLine(`Why\n\n${M} and  ${M}?`, ["lithium", "x · y"])).toBe("Why @lithium and @x · y?");
    expect(noteLine(`lost ${M}`, [])).toBe("lost");
  });
});

describe("toThread", () => {
  const note = (id: number, at: string, authorId = "a") => ({ kind: "note", id, at, authorId }) as ThreadNote;
  const flag = (over: Partial<FlagRecord>): FlagRecord => ({
    ...{ id: 1, by: "Ada", byId: "a", at: "2026-01-01", clearedBy: null, clearedAt: null, noteId: null },
    ...over,
  });
  const short = (notes: ThreadNote[], flags: FlagRecord[]) =>
    toThread(notes, flags).map((t) => (t.kind === "flag" ? t.id : `${t.id}:${t.flagNote}`));

  it("shows a flag and the note written with it as one entry", () => {
    expect(short([note(5, "2026-01-01")], [flag({ noteId: 5 })])).toEqual(["5:set"]);
    expect(short([], [flag({})])).toEqual(["flag-1"]);
  });

  it("keeps both if the note was added later, or by someone else", () => {
    expect(short([note(5, "2026-01-02")], [flag({ noteId: 5 })])).toEqual(["flag-1", "5:added"]);
    expect(short([note(5, "2026-01-01", "b")], [flag({ noteId: 5 })]).sort()).toEqual(["5:added", "flag-1"]);
  });

  it("keeps what happened to cleared flags, among the other notes", () => {
    const cleared = flag({ noteId: 5, clearedAt: "2026-01-03", clearedBy: "Bob" });
    const again = flag({ id: 2, at: "2026-01-04" });
    expect(short([note(5, "2026-01-01"), note(6, "2026-01-02")], [cleared, again])).toEqual([
      "5:set",
      "6:null",
      "clear-1",
      "flag-2",
    ]);
  });
});

describe("mark in the URL", () => {
  it("is carried from page to page, unless it is unknown", () => {
    expect(pickScope({ mark: "flagged", site: "AB" })).toMatchObject({ mark: "flagged", site: "AB" });
    expect(routes.medications("AB1", pickScope({ mark: "flagged" }))).toBe("/subjects/AB1/medications?mark=flagged");
    for (const mark of ["other", "featured"]) expect(scopeQuery(pickScope({ mark }))).toBe("");
  });

  it("is left out of links to a page, with the rest of the list", () => {
    expect(withoutScope("/subjects/AB1/medications", "mark=flagged&site=AB&from=2024-01-01")).toBe(
      "/subjects/AB1/medications?from=2024-01-01",
    );
    expect(withoutScope("/subjects/AB1", "?site=AB&note=3")).toBe("/subjects/AB1");
  });

  it("is added again when such a link is opened from a list", () => {
    expect(withScope("/subjects/AB1/medications?full=1", { mark: "flagged" })).toBe(
      "/subjects/AB1/medications?full=1&mark=flagged",
    );
    expect(withScope("/subjects/AB1", { mark: "flagged" })).toBe("/subjects/AB1?mark=flagged");
    expect(withScope("/subjects/AB1?full=1", {})).toBe("/subjects/AB1?full=1");
  });
});

describe("marked subjects", () => {
  const all = ["A1", "A2", "A3", "B1", "B2"].map((id) => ({ id, siteId: id[0] }) as SubjectSummary);
  const flag = { by: "Alice", at: "2026-12-28T00:00:00.000Z", note: null };
  const marks = { flags: { A1: flag, A3: flag, B2: flag }, notes: {} };
  const ids = (list: { id: string }[]) => list.map((s) => s.id);

  it("combine with the other filters", () => {
    expect(ids(scopeSubjects(all, { mark: "flagged" }, marks))).toEqual(["A1", "A3", "B2"]);
    expect(ids(scopeSubjects(all, { mark: "flagged", site: "A" }, marks))).toEqual(["A1", "A3"]);
  });

  it("are none, not all, when the marks can't be read", () => {
    expect(scopeSubjects(all, { mark: "flagged" }, null)).toEqual([]);
    expect(scopeSubjects(all, {}, null)).toHaveLength(5);
  });

  it("have neighbours", () => {
    const flagged = scopeSubjects(all, { mark: "flagged" }, marks);
    expect(neighborsOf("A3", all, flagged)).toEqual({ prev: "A1", next: "B2", position: 2, total: 3 });
    expect(neighborsOf("A1", all, flagged)).toMatchObject({ prev: null, next: "A3", position: 1 });
  });

  it("go on from a subject whose flag was just cleared", () => {
    const rest = all.filter((s) => s.id === "A1" || s.id === "B2");
    expect(neighborsOf("A3", all, rest)).toEqual({ prev: "A1", next: "B2", position: 0, total: 2 });
    expect(neighborsOf("X9", all, rest)).toMatchObject({ prev: null, next: null, position: 0 });
  });
});

describe("notes", () => {
  const input = { subjectId: "AB1", body: "x", refs: [], about: null, path: "/subjects/AB1" };
  const body = (raw: string) => noteInput.parse({ ...input, body: raw }).body;

  it("keep their lines, without what can't be stored or seen", () => {
    expect(body("  a\r\n\r\n\r\n\r\nb\u0000\tc \n")).toBe("a\n\nb\tc");
    expect(body("<b>&amp; 😀")).toBe("<b>&amp; 😀");
  });

  it("need text, but not too much", () => {
    for (const bad of ["", " \n ", "\u0000", "x".repeat(NOTE_MAX + 1)]) {
      expect(noteInput.safeParse({ ...input, body: bad }).success, bad.slice(0, 5)).toBe(false);
    }
    expect(body("x".repeat(NOTE_MAX))).toHaveLength(NOTE_MAX);
    expect(noteInput.safeParse({ ...input, path: "/subjects/AB2" }).success).toBe(false);
    for (const noteId of [0, 1.5, "1", null]) expect(editInput.safeParse({ noteId, body: "x", refs: [] }).success).toBe(false);
  });

  it("are the same after editing", () => {
    const drug: RefKey = { kind: "drug", medId: 12 };
    const entry: RefKey = { kind: "entry", sourceForm: "f", medIdx: 2, medId: 12 };
    const cases: [string, RefKey[]][] = [
      ["one line", []],
      ["two\nlines", []],
      ["a gap\n\nhere", []],
      ["", []],
      [`${M} then\n${M}${M}, end`, [drug, entry, drug]],
    ];
    for (const [body, refs] of cases) {
      const doc = noteToDoc(
        body,
        refs.map((key) => ({ key, label: "x" })),
      );
      expect(docToNote(doc)).toEqual({ body, refs });
    }
  });

  it("only have the mentions that were picked", () => {
    const text = (t: string) => ({ type: "text", text: t });
    const doc = (...content: object[]) => ({ type: "doc", content: [{ type: "paragraph", content }] }) as JSONContent;
    expect(docToNote(doc(text("a"), { type: "hardBreak" }, text(`b${M}@c`)))).toEqual({ body: "a\nb@c", refs: [] });
    expect(docToNote(doc({ type: "mention", attrs: { ref: null, label: "x" } }))).toEqual({ body: "@x", refs: [] });
    expect(splitMentions(`${M}a${M}${M}`, [1, 2])).toEqual([1, "a", 2]);
  });

  it("have one reference per mention", () => {
    const refs = [{ kind: "drug", medId: 12 }];
    const ok = (v: object) => noteInput.safeParse({ ...input, ...v }).success;
    expect(ok({ body: M, refs })).toBe(true);
    expect(ok({ body: "x", refs })).toBe(false);
    expect(ok({ body: `${M}${M}`, refs })).toBe(false);
    expect(ok({ body: M, refs: [{ kind: "drug", medId: "12" }] })).toBe(false);
    expect(ok({ body: M, refs: [{ kind: "page", path: "https://x" }] })).toBe(false);
    expect(ok({ body: M.repeat(21), refs: Array(21).fill(refs[0]) })).toBe(false);
    expect(ok({ about: { kind: "variable", event: "baseline_arm_1", form: "f", field: "v" } })).toBe(true);
    expect(ok({ about: refs[0] })).toBe(false);
  });

  it("name the page they were written on", () => {
    expect(pageLabel("/subjects/AB1")).toBe("Record status");
    expect(pageLabel("/subjects/AB1/medications?full=1")).toBe("Medications");
    expect(pageLabel("/subjects/AB1/month_2_arm_1/perceived_stress_scale")).toBe("Perceived Stress Scale · Month 2");
    expect(pageLabel("/subjects/AB1/longitudinal/perceived_stress_scale")).toBe("Perceived Stress Scale · all visits");
  });

  it("don't repeat the author and day of the note above", () => {
    const at = (authorId: string, at: string) => ({ kind: "note", authorId, at }) as ThreadNote;
    const cleared: ThreadItem = { kind: "flag", id: "clear-1", set: false, by: "Ada", at: "2026-01-01T10:05" };
    const after = (prev: ThreadItem | undefined) => repeats(prev, at("a", "2026-01-01T10:10"), (iso) => iso.slice(0, 10));
    expect(after(undefined)).toEqual({ author: false, day: false });
    expect(after(at("a", "2026-01-01T10:00"))).toEqual({ author: true, day: true });
    expect(after(at("a", "2025-12-31T10:00"))).toEqual({ author: true, day: false });
    // The time alone would seem to belong to the other one's note.
    expect(after(at("b", "2026-01-01T10:00"))).toEqual({ author: false, day: false });
    expect(after(cleared)).toEqual({ author: false, day: false });
  });
});

describe("references", () => {
  const med = (over: Partial<MedRow>): MedRow => ({
    sourceForm: "current_pharmaceutical_treatment_floating_med_125",
    medIdx: 1,
    medId: 12,
    medName: "risperidone",
    medClass: "ANTIPSYCHOTIC",
    indication: null,
    indicationComment: null,
    dosage: 2,
    use: 1,
    frequencyPerMonth: null,
    compliance: 90,
    start: "2024-03-01",
    end: "2024-06-12",
    stopped: true,
    durationDays: null,
    durationSource: null,
    startSource: null,
    ...over,
  });
  const suggest = (...meds: MedRow[]) => medicationSuggestions(toTimelineRows(meds, "2024-01-01", "2025-01-01").rows);

  it("offer a drug, then its entries if there are several", () => {
    expect(suggest(med({})).map((s) => s.key.kind)).toEqual(["drug"]);
    const two = suggest(med({}), med({ medIdx: 2, dosage: 4, start: "2024-06-13", end: "2024-08-01" }));
    expect(two.map((s) => s.key.kind)).toEqual(["drug", "entry", "entry"]);
    expect(two.map((s) => s.label)).toContain("risperidone · 4 mg · 2024-06-13 to 2024-08-01");
    expect(new Set(two.map((s) => refId(s.key))).size).toBe(3);
  });

  it("offer only entries for a code that stands for several drugs", () => {
    const unnamed = { medId: 333, medName: "antipsychotic, name unknown" };
    expect(suggest(med(unnamed), med({ ...unnamed, medIdx: 2 })).map((s) => s.key.kind)).toEqual(["entry", "entry"]);
  });

  it("are found by any words", () => {
    const all = suggest(med({}), med({ medIdx: 2, dosage: 4 }));
    expect(matchSuggestions(all, "RISP 4 mg", 9)).toHaveLength(1);
    // Not "all 2 entries"
    expect(matchSuggestions(all, "risp 2 mg", 9).map((s) => s.key.kind)).toEqual(["entry"]);
    expect(matchSuggestions(all, "", 2)).toHaveLength(3);
    expect(matchSuggestions(all, "home", 9)).toEqual([]);
  });

  const ativan = { medId: 201, medName: "lorazepam/Ativan", medClass: "BENZODIAZEPINE", start: "2024-05-01" };
  const antihistamine = {
    medId: 525,
    medName: "antihistamines: Benadryl Allergy Sinus, cetirizine/Zyrtec, loratadine/Claritin",
    medClass: "OTHER",
    medIdx: 7,
    start: "2022-09-15",
  };

  it("start with matches at the start of a word, with a drug and its entries together", () => {
    const all = suggest(med({ ...ativan, medIdx: 2 }), med({ ...ativan, medIdx: 3, dosage: 5 }), med(antihistamine));
    expect(matchSuggestions(all, "at", 9).map((s) => s.name)).toEqual([...Array(3).fill("lorazepam/Ativan"), "antihistamines"]);
    expect(matchSuggestions(all, "ativan 5", 9).map((s) => s.key.kind)).toEqual(["entry"]);
  });

  it("have a short name for a code that lists its drugs, and say which one was found", () => {
    const [s] = suggest(med(antihistamine));
    expect(s.label).toBe("antihistamines · 2 mg · 2022-09-15 to 2024-06-12");
    expect(matchedMember(s, ["at"])).toBe("loratadine/Claritin");
    expect(matchedMember(s, ["zyr"])).toBe("cetirizine/Zyrtec");
    expect(matchedMember(s, ["antihist"])).toBeNull();
    expect(matchedMember(s, ["20"])).toBeNull();
  });

  it("are in the order of the classes, then by start", () => {
    const all = suggest(
      med({ ...ativan, medIdx: 2, start: "2020-01-01" }),
      med({ medId: 305, medIdx: 3, start: "2024-05-01" }),
      med({}),
    );
    expect(all.map((s) => s.family)).toEqual(["antipsychotic", "antipsychotic", "benzodiazepine"]);
    expect(all.map((s) => s.key.kind !== "variable" && s.key.medId)).toEqual([12, 305, 201]);
  });

  it("know their place among the dated entries of the drug", () => {
    const all = suggest(
      med({ medIdx: 1, start: "2024-07-01", end: null, stopped: false }),
      med({ medIdx: 2, start: "2001-01-01", end: "2002-01-01" }),
      med({ medIdx: 3, start: null, end: null }),
      med({ ...ativan, medIdx: 4 }),
    );
    expect(all.map((s) => [s.key.kind, s.dates, s.steps])).toEqual([
      ["drug", undefined, { at: [0, 1], of: 2 }],
      ["entry", "2001-01-01 to 2002-01-01", { at: [0], of: 2 }],
      ["entry", expect.stringMatching("2024-07-01"), { at: [1], of: 2 }],
      ["entry", "no dates", { at: [], of: 2 }],
      ["drug", "2024-05-01 to 2024-06-12", { at: [0], of: 1 }],
    ]);
    expect(medicationSuggestions([])).toEqual([]);
  });

  it("find what the list offers for a bar on the timeline", () => {
    const rows = toTimelineRows([med({}), med({ medIdx: 2 }), med({ ...ativan, medIdx: 3 })], "2024-01-01", "2025-01-01").rows;
    const all = medicationSuggestions(rows);
    const offered = rows.map((r) => suggestionFor(all, entryKey(r))!.key);
    // Lorazepam has only one entry, so the list has no separate item for it.
    expect(offered.map((k) => k.kind).sort()).toEqual(["drug", "entry", "entry"]);
    rows.forEach((r, i) => expect(offered[i].kind !== "variable" && isAboutRow(offered[i], r)).toBe(true));
    expect(suggestionFor(all, { kind: "entry", sourceForm: "x", medIdx: 1, medId: 999 })).toBeUndefined();
  });

  it("aren't about an entry whose slot has another drug now", () => {
    const [row] = toTimelineRows([med({})], "2024-01-01", "2025-01-01").rows;
    expect(isAboutRow(entryKey(row), row)).toBe(true);
    expect(isAboutRow({ ...entryKey(row), medId: 13 }, row)).toBe(false);
    expect(isAboutRow({ ...entryKey(row), medIdx: 2 }, row)).toBe(false);
    expect(isAboutRow({ kind: "drug", medId: 12 }, row)).toBe(true);
  });

  it("are the same after being stored", () => {
    const keys: RefKey[] = [
      { kind: "drug", medId: 12 },
      { kind: "entry", sourceForm: "f", medIdx: 3, medId: 12 },
      { kind: "variable", event: "baseline_arm_1", form: "f", field: "v" },
    ];
    expect(keys.map((k) => rowToKey(keyToRow(k)))).toEqual(keys);
  });

  it("point to a drug on the timeline", () => {
    const med = (q: string) => pickMed(new URLSearchParams(q));
    expect([med("med=12"), med("med=-9"), med("med=x"), med("med=1e3"), med("")]).toEqual([12, -9, null, null, null]);
  });

  it("point to an entry on the timeline", () => {
    const entry = (q: string) => pickMedEntry(new URLSearchParams(q));
    const path = routes.medication("AB1", 12, "past_treatment:2");
    expect(entry(path.split("?")[1])).toBe("past_treatment:2");
    expect(entry("entry=past_treatment%3A2")).toBe("past_treatment:2");
    for (const bad of ["", "entry=", "entry=a", "entry=a:b", "entry=a b:1", 'entry=a":1', "entry=a:1:2"]) {
      expect(entry(bad), bad).toBeNull();
    }
  });

  it("keep the settings of the timeline", () => {
    const link = routes.medication("AB1", 12, "f:2");
    const onPage = "/subjects/AB1/medications?full=1&to=2020-10-19&med=9&entry=g:1";
    expect(keepMedicationView(link, onPage)).toBe("/subjects/AB1/medications?full=1&to=2020-10-19&med=12&entry=f:2");
    expect(keepMedicationView(link, "/subjects/AB1/medications", onPage), "the first one counts").toBe(link);
    for (const other of ["/subjects/AB1?x=1", "/subjects/AB2/medications?full=1", "/subjects/AB1/e_arm_1/f"]) {
      expect(keepMedicationView(link, other), other).toBe(link);
    }
  });
});

describe("a link to a note", () => {
  it("opens the page it was written on", () => {
    expect(withNote("/subjects/AB1", 3)).toBe("/subjects/AB1?note=3");
    const path = withNote("/subjects/AB1/medications?full=1&to=2020-10-19", 3);
    expect(path).toBe("/subjects/AB1/medications?full=1&to=2020-10-19&note=3");
    expect(withoutScope(...(path.split("?") as [string, string]))).toBe("/subjects/AB1/medications?full=1&to=2020-10-19");
  });
});
