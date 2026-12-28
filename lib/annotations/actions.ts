"use server";

import { sql, type Transaction, type UpdateObject } from "kysely";
import { updateTag } from "next/cache";
import type { z } from "zod";
import { ANNOTATIONS_TAG } from "../queries/annotations";
import { getSubject } from "../queries/subjects";
import { getAuthor } from "../session";
import { annotationsDb } from "./db";
import { annotationsReady } from "./migrate";
import type { AnnotationsDB } from "./tables";
import { type Author, saveUser } from "./users";
import { commentIdInput, commentInput, editInput, featureInput, flagInput, subjectInput } from "./validate";

/** `error` is for the user. */
export type ActionResult = { ok: true } | { ok: false; error: string };

/** What the user can do something about. Undoes the write, and is shown to them. */
class Refused extends Error {}

/**
 * Every write goes through here. Anyone can call these functions with a POST request, so nothing
 * the browser sends is trusted: the author comes from the session, and the rest is checked.
 */
async function write<T extends { subjectId?: string; commentId?: number }>(
  schema: z.ZodType<T>,
  input: unknown,
  run: (trx: Transaction<AnnotationsDB>, value: T, author: Author) => Promise<unknown>,
): Promise<ActionResult> {
  const author = await getAuthor();
  if (!author) return { ok: false, error: "Sign out and in again to save this." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { subjectId } = parsed.data;

  try {
    if (subjectId !== undefined && !(await getSubject(subjectId))) throw new Refused("There is no such subject.");
    await annotationsReady();
    await annotationsDb.transaction().execute(async (trx) => {
      await saveUser(trx, author);
      await run(trx, parsed.data, author);
    });
  } catch (error) {
    if (error instanceof Refused) return { ok: false, error: error.message };
    console.error("Couldn't save:", error);
    return { ok: false, error: "Couldn't save. Try again in a moment." };
  }
  updateTag(ANNOTATIONS_TAG);
  return { ok: true };
}

/** Takes the wanted state instead of toggling: two people clicking at once don't undo each other. */
export async function setFlag(subjectId: string, on: boolean): Promise<ActionResult> {
  return write(flagInput, { subjectId, on }, (trx, v, author) =>
    v.on
      ? trx
          .insertInto("flags")
          .values({ subject_id: v.subjectId, flagged_by: author.id })
          .onConflict((oc) => oc.column("subject_id").where("cleared_at", "is", null).doNothing())
          .execute()
      : trx
          .updateTable("flags")
          .set({ cleared_by: author.id, cleared_at: sql`now()` })
          .where("subject_id", "=", v.subjectId)
          .where("cleared_at", "is", null)
          .execute(),
  );
}

/** Undoes clearing a flag, just after: the flag is again that of whoever set it. */
export async function restoreFlag(subjectId: string): Promise<ActionResult> {
  return write(subjectInput, { subjectId }, (trx, v, author) =>
    trx
      .updateTable("flags")
      .set({ cleared_by: null, cleared_at: null })
      .where("id", "=", (eb) =>
        eb.selectFrom("flags").select("id").where("subject_id", "=", v.subjectId).orderBy("id", "desc").limit(1),
      )
      .where("cleared_by", "=", author.id)
      .where("cleared_at", ">", sql<Date>`now() - interval '5 minutes'`)
      .execute(),
  );
}

/** Also changes the caption or page of a subject that is featured already. */
export async function featureSubject(subjectId: string, caption: string, path: string): Promise<ActionResult> {
  return write(featureInput, { subjectId, caption, path }, async (trx, v, author) => {
    await closeFeatured(trx, v.subjectId, author);
    await trx
      .insertInto("featured")
      .values({ subject_id: v.subjectId, caption: v.caption, path: v.path, featured_by: author.id })
      .execute();
  });
}

export async function unfeatureSubject(subjectId: string): Promise<ActionResult> {
  return write(subjectInput, { subjectId }, (trx, v, author) => closeFeatured(trx, v.subjectId, author));
}

async function closeFeatured(trx: Transaction<AnnotationsDB>, subjectId: string, author: Author) {
  await trx
    .updateTable("featured")
    .set({ removed_by: author.id, removed_at: sql`now()` })
    .where("subject_id", "=", subjectId)
    .where("removed_at", "is", null)
    .execute();
}

/** `path`: the page it is written on. */
export async function addComment(subjectId: string, body: string, path: string): Promise<ActionResult> {
  return write(commentInput, { subjectId, body, path }, (trx, v, author) =>
    trx.insertInto("comments").values({ subject_id: v.subjectId, author_id: author.id, body: v.body, path: v.path }).execute(),
  );
}

export async function editComment(commentId: number, body: string): Promise<ActionResult> {
  return write(editInput, { commentId, body }, (trx, v, author) =>
    changeOwnComment(trx, v.commentId, author, { body: v.body, edited_at: sql<Date>`now()` }),
  );
}

/** Hides it. The row stays. */
export async function deleteComment(commentId: number): Promise<ActionResult> {
  return write(commentIdInput, { commentId }, (trx, v, author) =>
    changeOwnComment(trx, v.commentId, author, { deleted_at: sql<Date>`now()` }),
  );
}

async function changeOwnComment(
  trx: Transaction<AnnotationsDB>,
  id: number,
  author: Author,
  changes: UpdateObject<AnnotationsDB, "comments">,
) {
  const changed = await trx
    .updateTable("comments")
    .set(changes)
    .where("id", "=", id)
    .where("author_id", "=", author.id)
    .where("deleted_at", "is", null)
    .returning("id")
    .executeTakeFirst();
  if (!changed) throw new Refused("Only the author can change a comment, and this one may be deleted.");
}
