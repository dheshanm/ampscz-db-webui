import "server-only";

import { sql } from "kysely";
import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { annotationsDb } from "../annotations/db";
import { commentLine } from "../annotations/comment-text";
import type { Marks } from "../annotations/marks";
import { annotationsReady } from "../annotations/migrate";
import { rowToKey } from "../annotations/ref-rows";
import type { ThreadRef } from "../annotations/refs";
import { type ThreadItem, toThread } from "../annotations/thread";
import { describeRefs } from "./comment-refs";

/** Expired by every write (lib/annotations/actions.ts). */
export const ANNOTATIONS_TAG = "annotations";

/** Lists show the beginning of a flag's note, in characters. All of it is in the thread. */
const NOTE_MAX = 300;

/**
 * All open flags and numbers of comments. Cached like the forms data, because a request-time read
 * would stop subject pages from being prefetched. Writers see their change at once; others keep a
 * page they have already loaded for up to a minute (`stale`).
 */
export async function getMarks(): Promise<Marks> {
  "use cache";
  cacheTag(ANNOTATIONS_TAG);
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });

  await annotationsReady();
  const [flags, labels, comments] = await Promise.all([
    annotationsDb
      .selectFrom("flags as f")
      .innerJoin("users as u", "u.id", "f.flagged_by")
      .leftJoin("comments as c", (join) => join.onRef("c.id", "=", "f.comment_id").on("c.deleted_at", "is", null))
      .select(["f.subject_id", "f.flagged_at", "u.name", "c.id as note_id", "c.body"])
      .where("f.cleared_at", "is", null)
      .orderBy("f.flagged_at", "desc")
      .execute(),
    annotationsDb
      .selectFrom("flags as f")
      .innerJoin("comment_refs as r", "r.comment_id", "f.comment_id")
      .select(["r.comment_id", "r.label"])
      .where("f.cleared_at", "is", null)
      .where("r.inline", "=", true)
      .orderBy("r.position")
      .execute(),
    annotationsDb
      .selectFrom("comments")
      .select(["subject_id", sql<number>`count(*)::int`.as("n")])
      .where("deleted_at", "is", null)
      .groupBy("subject_id")
      .execute(),
  ]);
  const noteOf = (id: number | null, body: string | null) => {
    if (id === null || body === null) return null;
    const text = commentLine(
      body,
      labels.filter((l) => l.comment_id === id).map((l) => l.label),
    );
    return { id, text: text.length > NOTE_MAX ? `${text.slice(0, NOTE_MAX).trimEnd()}…` : text };
  };
  return {
    flags: Object.fromEntries(
      flags.map((f) => [f.subject_id, { by: f.name, at: f.flagged_at.toISOString(), note: noteOf(f.note_id, f.body) }]),
    ),
    comments: Object.fromEntries(comments.map((c) => [c.subject_id, c.n])),
  };
}

/** A subject's comments, and when its flag was set and cleared, oldest first. */
export async function getThread(subjectId: string): Promise<ThreadItem[]> {
  "use cache";
  cacheTag(ANNOTATIONS_TAG);
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });

  await annotationsReady();
  const [comments, refs, flags] = await Promise.all([
    annotationsDb
      .selectFrom("comments as c")
      .innerJoin("users as u", "u.id", "c.author_id")
      .select(["c.id", "c.author_id", "u.name", "c.body", "c.path", "c.created_at", "c.edited_at"])
      .where("c.subject_id", "=", subjectId)
      .where("c.deleted_at", "is", null)
      .execute(),
    annotationsDb
      .selectFrom("comment_refs as r")
      .innerJoin("comments as c", "c.id", "r.comment_id")
      .selectAll("r")
      .where("c.subject_id", "=", subjectId)
      .where("c.deleted_at", "is", null)
      .orderBy("r.comment_id")
      .orderBy("r.position")
      .execute(),
    annotationsDb
      .selectFrom("flags as f")
      .innerJoin("users as u", "u.id", "f.flagged_by")
      .leftJoin("users as c", "c.id", "f.cleared_by")
      .select(["f.id", "f.flagged_at", "f.flagged_by", "u.name", "f.cleared_at", "c.name as cleared_by", "f.comment_id"])
      .where("f.subject_id", "=", subjectId)
      .execute(),
  ]);
  const known = refs.flatMap((row) => {
    const key = rowToKey(row);
    return key ? [{ row, key }] : [];
  });
  const infos = await describeRefs(
    subjectId,
    known.map((r) => r.key),
  );
  const refsOf = (id: number): ThreadRef[] =>
    known.flatMap(({ row, key }, i) =>
      row.comment_id === id ? [{ ...infos[i], key, inline: row.inline, label: row.label }] : [],
    );
  return toThread(
    comments.map((c) => ({
      kind: "comment",
      id: c.id,
      authorId: c.author_id,
      author: c.name,
      body: c.body,
      refs: refsOf(c.id),
      path: c.path,
      at: c.created_at.toISOString(),
      editedAt: c.edited_at?.toISOString() ?? null,
    })),
    flags.map((f) => ({
      id: f.id,
      by: f.name,
      byId: f.flagged_by,
      at: f.flagged_at.toISOString(),
      clearedBy: f.cleared_by,
      clearedAt: f.cleared_at?.toISOString() ?? null,
      commentId: f.comment_id,
    })),
  );
}

/** Null if it can't be read. Pages then leave it out, instead of failing with it. */
async function orNull<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

export const tryMarks = () => orNull(getMarks());
export const tryThread = (subjectId: string) => orNull(getThread(subjectId));
