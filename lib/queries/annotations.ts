import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { annotationsDb } from "../annotations/db";
import type { Marks } from "../annotations/marks";
import { annotationsReady } from "../annotations/migrate";

/** Expired by every write (lib/annotations/actions.ts). */
export const ANNOTATIONS_TAG = "annotations";

/**
 * All open flags and featured subjects. Cached like the forms data, because a request-time read would
 * stop subject pages from being prefetched. Writers see their change at once; others keep a page
 * they have already loaded for up to a minute (`stale`).
 */
export async function getMarks(): Promise<Marks> {
  "use cache";
  cacheTag(ANNOTATIONS_TAG);
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });

  await annotationsReady();
  const [flags, featured] = await Promise.all([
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
  ]);
  return {
    flags: Object.fromEntries(flags.map((f) => [f.subject_id, { by: f.name, at: f.flagged_at.toISOString() }])),
    featured: Object.fromEntries(
      featured.map((f) => [f.subject_id, { caption: f.caption, path: f.path, by: f.name, at: f.featured_at.toISOString() }]),
    ),
  };
}

/** Null if they can't be read. Pages then leave them out, instead of failing with them. */
export async function tryMarks(): Promise<Marks | null> {
  try {
    return await getMarks();
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
