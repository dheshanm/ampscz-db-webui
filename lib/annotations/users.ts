import "server-only";

import type { Kysely } from "kysely";
import { annotationsDb } from "./db";
import { annotationsReady } from "./migrate";
import type { AnnotationsDB } from "./tables";

export interface Author {
  id: string;
  name: string;
  email: string | null;
}

/** The author when sign-in is off. Only ever in `webui_dev` (see ./schema-name). */
export const GUEST: Author = { id: "guest", name: "Guest", email: null };

/** Adds the user, or updates their name and email. Pass the transaction of the entry that refers to them. */
export async function saveUser(db: Kysely<AnnotationsDB>, { id, name, email }: Author): Promise<void> {
  await db
    .insertInto("users")
    .values({ id, name, email })
    .onConflict((oc) => oc.column("id").doUpdateSet({ name, email }))
    .execute();
}

/** For signing in, which must work without this: never throws. */
export async function recordSignIn(user: Author): Promise<void> {
  try {
    await annotationsReady();
    await saveUser(annotationsDb, user);
  } catch (error) {
    console.error("Couldn't save the user who signed in:", error);
  }
}
