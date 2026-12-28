"use server";

import { type Selectable, sql, type Transaction, type UpdateObject } from "kysely";
import { updateTag } from "next/cache";
import type { z } from "zod";
import { ANNOTATIONS_TAG } from "../queries/annotations";
import { describeRefs } from "../queries/comment-refs";
import { getSubject } from "../queries/subjects";
import { getAuthor } from "../session";
import type { CommentText } from "./comment-text";
import { annotationsDb } from "./db";
import { annotationsReady } from "./migrate";
import { keyToRow, rowToKey } from "./ref-rows";
import { type RefKey, refId, type VariableKey } from "./refs";
import type { AnnotationsDB, CommentRefsTable } from "./tables";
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

/** `about`: the variable it was written beside, if any. `path`: the page it is written on. */
export async function addComment(
  subjectId: string,
  { body, refs }: CommentText,
  about: VariableKey | null,
  path: string,
): Promise<ActionResult> {
  return write(commentInput, { subjectId, body, refs, about, path }, async (trx, v, author) => {
    const { id } = await trx
      .insertInto("comments")
      .values({ subject_id: v.subjectId, author_id: author.id, body: v.body, path: v.path })
      .returning("id")
      .executeTakeFirstOrThrow();
    await insertRefs(trx, id, v.subjectId, v.about ? [{ key: v.about, position: 0 }, ...inText(v.refs)] : inText(v.refs));
  });
}

/** Mentions are replaced. What the comment is about stays. */
export async function editComment(commentId: number, { body, refs }: CommentText): Promise<ActionResult> {
  return write(editInput, { commentId, body, refs }, async (trx, v, author) => {
    const subjectId = await changeOwnComment(trx, v.commentId, author, { body: v.body, edited_at: sql<Date>`now()` });
    const old = await trx
      .deleteFrom("comment_refs")
      .where("comment_id", "=", v.commentId)
      .where("inline", "=", true)
      .returningAll()
      .execute();
    await insertRefs(trx, v.commentId, subjectId, inText(v.refs), labelsOf(old));
  });
}

function labelsOf(rows: Selectable<CommentRefsTable>[]): Map<string, string> {
  return new Map(
    rows.flatMap((r) => {
      const key = rowToKey(r);
      return key ? [[refId(key), r.label]] : [];
    }),
  );
}

interface PlacedRef {
  key: RefKey;
  position: number;
}

const inText = (refs: RefKey[]): PlacedRef[] => refs.map((key, i) => ({ key, position: i + 1 }));

/**
 * The labels come from the data, never from the browser: a link must not say something else than where
 * it leads. `known`: labels of the comment before it was edited. Those stay, also if the data changed since.
 */
async function insertRefs(
  trx: Transaction<AnnotationsDB>,
  commentId: number,
  subjectId: string,
  refs: PlacedRef[],
  known = new Map<string, string>(),
) {
  if (refs.length === 0) return;
  const added = refs.filter((r) => !known.has(refId(r.key)));
  const infos = await describeRefs(
    subjectId,
    added.map((r) => r.key),
  );
  const labels = new Map(known);
  infos.forEach((info, i) => {
    if (info.problem) throw new Refused(info.problem);
    labels.set(refId(added[i].key), info.label);
  });
  await trx
    .insertInto("comment_refs")
    .values(
      refs.map(({ key, position }) => ({
        comment_id: commentId,
        position,
        inline: position > 0,
        label: labels.get(refId(key))!,
        ...keyToRow(key),
      })),
    )
    .execute();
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
    .returning("subject_id")
    .executeTakeFirst();
  if (!changed) throw new Refused("Only the author can change a comment, and this one may be deleted.");
  return changed.subject_id;
}
