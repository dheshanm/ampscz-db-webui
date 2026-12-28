import "server-only";

import { sql } from "kysely";
import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { annotationsDb } from "../annotations/db";
import type { Marks } from "../annotations/marks";
import { annotationsReady } from "../annotations/migrate";
import { rowToKey } from "../annotations/ref-rows";
import type { ThreadRef } from "../annotations/refs";
import type { ThreadItem } from "../annotations/thread";
import { describeRefs } from "./comment-refs";

/** Expired by every write (lib/annotations/actions.ts). */
export const ANNOTATIONS_TAG = "annotations";

/**
 * All open flags, featured subjects and numbers of comments. Cached like the forms data, because a request-time read would
 * stop subject pages from being prefetched. Writers see their change at once; others keep a page
 * they have already loaded for up to a minute (`stale`).
 */
export async function getMarks(): Promise<Marks> {
  "use cache";
  cacheTag(ANNOTATIONS_TAG);
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });

  await annotationsReady();
  const [flags, featured, comments] = await Promise.all([
    annotationsDb
      .selectFrom("flags as f")
      .innerJoin("users as u", "u.id", "f.flagged_by")
      .select(["f.subject_id", "f.flagged_at", "u.name"])
      .where("f.cleared_at", "is", null)
      .execute(),
    annotationsDb
      .selectFrom("featured as f")
      .innerJoin("users as u", "u.id", "f.featured_by")
      .select(["f.subject_id", "f.caption", "f.path", "f.featured_at", "u.name"])
      .where("f.removed_at", "is", null)
      .orderBy("f.featured_at", "desc")
      .execute(),
    annotationsDb
      .selectFrom("comments")
      .select(["subject_id", sql<number>`count(*)::int`.as("n")])
      .where("deleted_at", "is", null)
      .groupBy("subject_id")
      .execute(),
  ]);
  return {
    flags: Object.fromEntries(flags.map((f) => [f.subject_id, { by: f.name, at: f.flagged_at.toISOString() }])),
    featured: Object.fromEntries(
      featured.map((f) => [f.subject_id, { caption: f.caption, path: f.path, by: f.name, at: f.featured_at.toISOString() }]),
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
      .select(["f.id", "f.flagged_at", "u.name as flagged_by", "f.cleared_at", "c.name as cleared_by"])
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
  const items: ThreadItem[] = [
    ...comments.map((c) => ({
      kind: "comment" as const,
      id: c.id,
      authorId: c.author_id,
      author: c.name,
      body: c.body,
      refs: refsOf(c.id),
      path: c.path,
      at: c.created_at.toISOString(),
      editedAt: c.edited_at?.toISOString() ?? null,
    })),
    ...flags.flatMap((f) => [
      { kind: "flag" as const, id: `flag-${f.id}`, set: true, by: f.flagged_by, at: f.flagged_at.toISOString() },
      ...(f.cleared_at
        ? [{ kind: "flag" as const, id: `clear-${f.id}`, set: false, by: f.cleared_by ?? "", at: f.cleared_at.toISOString() }]
        : []),
    ]),
  ];
  return items.sort((a, b) => a.at.localeCompare(b.at));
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
