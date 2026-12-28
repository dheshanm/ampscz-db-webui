import { describe, expect, it } from "vitest";
import { MIGRATIONS } from "../annotations/migrations";
import { annotationSchema } from "../annotations/schema-name";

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
