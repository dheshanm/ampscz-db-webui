/** What the server accepts from the browser. The messages are shown to the user. */
import { z } from "zod";
import { safeNextPath } from "../auth-config";

export const CAPTION_MAX = 200;

const subjectId = z.string().min(1).max(50);

/** A page of this site about this subject: it becomes a link that others click. */
export function isPageOf(subjectId: string, path: string): boolean {
  if (safeNextPath(path) !== path) return false;
  const base = `/subjects/${subjectId}`;
  return path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}?`);
}

export const flagInput = z.object({ subjectId, on: z.boolean() });

export const subjectInput = z.object({ subjectId });

export const featureInput = z
  .object({
    subjectId,
    caption: z
      .string()
      .trim()
      .min(1, "Say what the subject is an example of.")
      .max(CAPTION_MAX, `Use at most ${CAPTION_MAX} characters.`),
    path: z.string().max(2000),
  })
  .refine((v) => isPageOf(v.subjectId, v.path), "That page isn't about this subject.");
