import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { type Author, GUEST } from "./annotations/users";
import { readViewer, type Viewer } from "./auth";
import { SIGN_IN_PATH } from "./auth-config";

/**
 * Who is looking at the page. A private cache, so that pages calling it can
 * still be prefetched (see "Loading states" in the README).
 */
export async function getViewer(): Promise<Viewer> {
  "use cache: private";
  // Read the request before the settings: the build has no sign-in settings, and
  // would otherwise prerender every page as "no sign-in needed".
  const requestHeaders = await headers();
  return readViewer(new Headers(requestHeaders));
}

/**
 * Call before loading data in every page. The proxy has already turned away
 * requests without a session; this holds if the proxy is ever bypassed.
 */
export async function requireUser(): Promise<void> {
  const { signInRequired, user } = await getViewer();
  if (signInRequired && !user) redirect(SIGN_IN_PATH);
}

/**
 * Who is writing, for server actions: always from the session, never from what the browser sends.
 * Null if they have to sign in (again) first.
 */
export async function getAuthor(): Promise<Author | null> {
  const { signInRequired, user } = await readViewer(await headers());
  if (!signInRequired) return GUEST;
  return user?.id ? { id: user.id, name: user.name, email: user.email } : null;
}
