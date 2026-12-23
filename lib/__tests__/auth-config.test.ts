import { describe, expect, it } from "vitest";
import { isPublicPath, readAuthConfig, safeNextPath, signInPath } from "../auth-config";

const ALL = {
  BETTER_AUTH_URL: "https://forms.example.org/",
  BETTER_AUTH_SECRET: "x".repeat(32),
  OIDC_DISCOVERY_URL: "https://id.example.org/.well-known/openid-configuration",
  OIDC_CLIENT_ID: "client",
  OIDC_CLIENT_SECRET: "secret",
};

describe("readAuthConfig", () => {
  it("is off in development when nothing is set", () => {
    expect(readAuthConfig({ NODE_ENV: "development" })).toBeNull();
    expect(readAuthConfig({ NODE_ENV: "development", OIDC_CLIENT_ID: "", BETTER_AUTH_URL: "  " })).toBeNull();
  });

  it("refuses to run in production without sign-in unless told to", () => {
    expect(() => readAuthConfig({ NODE_ENV: "production" })).toThrow(/not configured/);
    expect(() => readAuthConfig({ NODE_ENV: "production", AUTH_DISABLED: "false" })).toThrow(/not configured/);
    expect(readAuthConfig({ NODE_ENV: "production", AUTH_DISABLED: "true" })).toBeNull();
  });

  it("is on whenever everything is set", () => {
    for (const NODE_ENV of ["development", "production"]) {
      expect(readAuthConfig({ ...ALL, NODE_ENV })).toMatchObject({
        baseURL: "https://forms.example.org",
        clientId: "client",
        providerName: "single sign-on",
      });
    }
    expect(readAuthConfig({ ...ALL, OIDC_PROVIDER_NAME: "Authentik" })?.providerName).toBe("Authentik");
  });

  it("names what is missing, in any environment", () => {
    for (const key of Object.keys(ALL)) {
      expect(() => readAuthConfig({ ...ALL, [key]: "", NODE_ENV: "development" })).toThrow(`Missing: ${key}.`);
      expect(() => readAuthConfig({ ...ALL, [key]: undefined, AUTH_DISABLED: "true" })).toThrow(`Missing: ${key}.`);
    }
  });

  it("rejects contradictory or unusable settings", () => {
    expect(() => readAuthConfig({ ...ALL, AUTH_DISABLED: "true" })).toThrow(/contradicts/);
    expect(() => readAuthConfig({ ...ALL, BETTER_AUTH_SECRET: "short" })).toThrow(/at least 32/);
    expect(() => readAuthConfig({ ...ALL, BETTER_AUTH_URL: "forms.example.org" })).toThrow(/BETTER_AUTH_URL/);
    expect(() => readAuthConfig({ ...ALL, OIDC_DISCOVERY_URL: "ftp://id.example.org" })).toThrow(/OIDC_DISCOVERY_URL/);
  });
});

describe("isPublicPath", () => {
  it("lets through only the sign-in page, its API and the tab icon", () => {
    for (const p of ["/sign-in", "/api/auth/callback/oidc", "/favicon.ico"]) expect(isPublicPath(p)).toBe(true);
    for (const p of ["/", "/sign-in/x", "/sign-in-x", "/api/auth", "/api/authx", "/api/search", "/subjects/x.png", "/subjects/favicon.ico"]) {
      expect(isPublicPath(p)).toBe(false);
    }
  });
});

describe("safeNextPath", () => {
  it("keeps pages of this site, with their query", () => {
    expect(safeNextPath("/subjects/AB1?site=AB&q=a%20b")).toBe("/subjects/AB1?site=AB&q=a%20b");
  });

  it("replaces everything else with the home page", () => {
    const bad = [
      null, undefined, "", "subjects", "https://evil.example", "//evil.example", "/\\evil.example",
      "/\t/evil.example", "/.//evil.example", "/x/..//evil.example", "javascript:alert(1)", "/sign-in?next=/x", "/api/search?q=ab",
    ];
    for (const raw of bad) expect(safeNextPath(raw), String(raw)).toBe("/");
  });

  it("round-trips through the sign-in link", () => {
    const link = new URL(signInPath("/explore?field=a&event=b"), "http://x");
    expect(safeNextPath(link.searchParams.get("next"))).toBe("/explore?field=a&event=b");
    expect(signInPath("/")).toBe("/sign-in");
  });
});
