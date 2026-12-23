/**
 * Sign-in is optional and controlled by environment variables alone:
 *
 *   none set, development   → no sign-in
 *   none set, production    → error, unless AUTH_DISABLED=true
 *   some set                → error
 *   all set                 → sign-in required
 *
 * The errors are deliberate: a lost env file must stop the server, not publish
 * the data without a login.
 */

const REQUIRED = [
  "BETTER_AUTH_URL",
  "BETTER_AUTH_SECRET",
  "OIDC_DISCOVERY_URL",
  "OIDC_CLIENT_ID",
  "OIDC_CLIENT_SECRET",
] as const;

const MIN_SECRET_LENGTH = 32;

export interface AuthConfig {
  /** Public origin of the app, without a trailing slash. */
  baseURL: string;
  secret: string;
  discoveryUrl: string;
  clientId: string;
  clientSecret: string;
  /** Shown on the sign-in button. */
  providerName: string;
}

/** The sign-in settings, or null when sign-in is off. Throws when they are unusable. */
export function readAuthConfig(env: Record<string, string | undefined>): AuthConfig | null {
  const value = (key: string) => env[key]?.trim() ?? "";
  const missing = REQUIRED.filter((key) => !value(key));
  const disabled = value("AUTH_DISABLED") === "true";

  if (missing.length === REQUIRED.length) {
    if (disabled || env.NODE_ENV !== "production") return null;
    throw new Error(
      `Sign-in is not configured. Set ${REQUIRED.join(", ")}, or AUTH_DISABLED=true to run without a login (see .env.example).`,
    );
  }
  if (missing.length) throw new Error(`Sign-in is only partly configured. Missing: ${missing.join(", ")}.`);
  if (disabled) throw new Error("AUTH_DISABLED=true contradicts the sign-in settings. Remove one or the other.");
  if (value("BETTER_AUTH_SECRET").length < MIN_SECRET_LENGTH) {
    throw new Error(`BETTER_AUTH_SECRET must have at least ${MIN_SECRET_LENGTH} characters (openssl rand -base64 32).`);
  }

  return {
    baseURL: httpUrl("BETTER_AUTH_URL", value("BETTER_AUTH_URL")).origin,
    secret: value("BETTER_AUTH_SECRET"),
    discoveryUrl: httpUrl("OIDC_DISCOVERY_URL", value("OIDC_DISCOVERY_URL")).href,
    clientId: value("OIDC_CLIENT_ID"),
    clientSecret: value("OIDC_CLIENT_SECRET"),
    providerName: value("OIDC_PROVIDER_NAME") || "single sign-on",
  };
}

function httpUrl(key: string, raw: string): URL {
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (url?.protocol !== "https:" && url?.protocol !== "http:") throw new Error(`${key} is not an http(s) URL.`);
  return url;
}

export const SIGN_IN_PATH = "/sign-in";

/** Paths that work without a session. Everything else, other files included, needs one. */
export function isPublicPath(pathname: string): boolean {
  return pathname === SIGN_IN_PATH || pathname === "/favicon.ico" || pathname.startsWith("/api/auth/");
}

/** Where to go after signing in. Anything but a page of this site becomes "/". */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw?.startsWith("/")) return "/";
  const base = "http://this-site.invalid";
  if (!URL.canParse(raw, base)) return "/";
  const url = new URL(raw, base);
  // "/.//host" stays on this origin but normalizes to "//host", which browsers read as another site.
  if (url.origin !== base || url.pathname.startsWith("//")) return "/";
  if (url.pathname === SIGN_IN_PATH || url.pathname.startsWith("/api/")) return "/";
  return url.pathname + url.search;
}

export function signInPath(next: string): string {
  const path = safeNextPath(next);
  return path === "/" ? SIGN_IN_PATH : `${SIGN_IN_PATH}?next=${encodeURIComponent(path)}`;
}
