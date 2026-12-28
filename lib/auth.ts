import "server-only";

import { betterAuth } from "better-auth";
import { genericOAuth } from "better-auth/plugins";
import { recordSignIn } from "./annotations/users";
import { type AuthConfig, readAuthConfig, SIGN_IN_PATH } from "./auth-config";

/** Part of the redirect URI registered with the provider: /api/auth/callback/oidc */
export const PROVIDER_ID = "oidc";

const SESSION_SECONDS = 12 * 60 * 60;

/** Stands in for a missing email address, which better-auth requires. Never shown. */
const NO_EMAIL_DOMAIN = "no-email.invalid";

/**
 * better-auth without a database: the session *is* the encrypted cookie, so a
 * restart signs nobody out. better-auth also keeps users and sessions in memory,
 * but the proxy and the pages can each have their own copy, so nothing may rely
 * on it. That includes its user IDs, which are new after every restart: what
 * people write goes by `providerSubject` instead.
 */
function createAuth(config: AuthConfig) {
  return betterAuth({
    baseURL: config.baseURL,
    secret: config.secret,
    telemetry: { enabled: false },
    // Name and ID come from the provider alone. This would let people change their own, and so sign
    // comments as someone else.
    disabledPaths: ["/update-user"],
    user: {
      // Has to stay an input: better-auth silently drops the provider's value otherwise.
      additionalFields: { providerSubject: { type: "string", required: false } },
    },
    session: {
      // A fixed 12 hours from sign-in, never extended: this is also how long
      // someone removed at the provider can still use an open session.
      expiresIn: SESSION_SECONDS,
      disableSessionRefresh: true,
      cookieCache: { enabled: true, strategy: "jwe", maxAge: SESSION_SECONDS, refreshCache: false },
    },
    account: {
      storeStateStrategy: "cookie",
      // The provider's tokens aren't needed after sign-in, so keep them out of the browser.
      storeAccountCookie: false,
    },
    onAPIError: { errorURL: `${config.baseURL}${SIGN_IN_PATH}` },
    plugins: [
      genericOAuth({
        config: [
          {
            providerId: PROVIDER_ID,
            discoveryUrl: config.discoveryUrl,
            clientId: config.clientId,
            clientSecret: config.clientSecret,
            scopes: ["openid", "email", "profile"],
            overrideUserInfo: true,
            // Provider logout looks the account up in memory, so it would stop working after a restart.
            disableProviderLogout: true,
            mapProfileToUser: (profile) => {
              const id = String(profile.sub);
              const name = String(profile.name || profile.preferred_username || "Signed in");
              // Not awaited: signing in must not wait for the database, or fail with it.
              void recordSignIn({ id, name, email: profile.email || null });
              return { name, email: profile.email || `${id}@${NO_EMAIL_DOMAIN}`, providerSubject: id };
            },
          },
        ],
      }),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;

let auth: Auth | null | undefined;

/** Null when sign-in is off. Created on first use, so a build never contacts the provider. */
export function getAuth(): Auth | null {
  if (auth === undefined) {
    const config = readAuthConfig(process.env);
    auth = config && createAuth(config);
  }
  return auth;
}

export interface Viewer {
  /** Whether this server requires signing in. */
  signInRequired: boolean;
  user: {
    /** The provider's ID for them. Null in sessions from before it was kept: they can read, but not write. */
    id: string | null;
    name: string;
    email: string | null;
  } | null;
}

/** Validates the session cookie. Uncached: for the proxy and route handlers. Pages use `lib/session.ts`. */
export async function readViewer(headers: Headers): Promise<Viewer> {
  const instance = getAuth();
  if (!instance) return { signInRequired: false, user: null };

  const session = await instance.api.getSession({ headers });
  if (!session) return { signInRequired: true, user: null };
  const { providerSubject, name, email } = session.user;
  return {
    signInRequired: true,
    user: { id: providerSubject ?? null, name, email: email.endsWith(`@${NO_EMAIL_DOMAIN}`) ? null : email },
  };
}
