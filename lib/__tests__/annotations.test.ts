import { describe, expect, it } from "vitest";
import { MIGRATIONS } from "../annotations/migrations";
import { annotationSchema } from "../annotations/schema-name";
import { featureInput, isPageOf } from "../annotations/validate";
import type { SubjectSummary } from "../queries/subjects";
import { pickScope, routes, scopeQuery, withoutScope } from "../routes";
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

describe("featureInput", () => {
  const input = { subjectId: "AB1", caption: "  Dose changes ", path: "/subjects/AB1" };
  it("trims the caption, and needs one of a reasonable length", () => {
    expect(featureInput.parse(input).caption).toBe("Dose changes");
    expect(featureInput.safeParse({ ...input, caption: "  " }).success).toBe(false);
    expect(featureInput.safeParse({ ...input, caption: "x".repeat(201) }).success).toBe(false);
    expect(featureInput.safeParse({ ...input, path: "/subjects/AB2" }).success).toBe(false);
  });
});

describe("mark in the URL", () => {
  it("is carried from page to page, unless it is unknown", () => {
    expect(pickScope({ mark: "flagged", site: "AB" })).toMatchObject({ mark: "flagged", site: "AB" });
    expect(routes.medications("AB1", pickScope({ mark: "flagged" }))).toBe("/subjects/AB1/medications?mark=flagged");
    expect(scopeQuery(pickScope({ mark: "other" }))).toBe("");
  });

  it("is left out of links to a page, with the rest of the list", () => {
    expect(withoutScope("/subjects/AB1/medications", "mark=flagged&site=AB&from=2024-01-01")).toBe(
      "/subjects/AB1/medications?from=2024-01-01",
    );
    expect(withoutScope("/subjects/AB1", "?site=AB")).toBe("/subjects/AB1");
  });
});

describe("marked subjects", () => {
  const all = ["A1", "A2", "A3", "B1", "B2"].map((id) => ({ id, siteId: id[0] }) as SubjectSummary);
  const flag = { by: "Alice", at: "2026-12-28T00:00:00.000Z" };
  const marks = { flags: { A1: flag, A3: flag, B2: flag }, featured: {} };
  const ids = (list: { id: string }[]) => list.map((s) => s.id);

  it("combine with the other filters", () => {
    expect(ids(scopeSubjects(all, { mark: "flagged" }, marks))).toEqual(["A1", "A3", "B2"]);
    expect(ids(scopeSubjects(all, { mark: "flagged", site: "A" }, marks))).toEqual(["A1", "A3"]);
    expect(ids(scopeSubjects(all, { mark: "featured" }, marks))).toEqual([]);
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
