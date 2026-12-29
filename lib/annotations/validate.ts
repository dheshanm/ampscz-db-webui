/** What the server accepts from the browser. The messages are shown to the user. */
import { z } from "zod";
import { safeNextPath } from "../auth-config";
import { MENTION_CHAR } from "./comment-text";

export const COMMENT_MAX = 4000;

const subjectId = z.string().min(1).max(50);

/** A page of this site about this subject: it becomes a link that others click. */
export function isPageOf(subjectId: string, path: string): boolean {
  if (safeNextPath(path) !== path) return false;
  const base = `/subjects/${subjectId}`;
  return path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}?`);
}

export const subjectInput = z.object({ subjectId });

/** Without control characters (Postgres refuses NUL). U+FFFC stands for a mention. */
const body = z
  .string()
  .max(5 * COMMENT_MAX)
  .transform((s) =>
    s
      .replace(/\r\n?/g, "\n")
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  )
  .pipe(z.string().min(1, "Write something first.").max(COMMENT_MAX, `Use at most ${COMMENT_MAX} characters.`));

const name = z.string().min(1).max(200);
const int = z.int().min(-2147483648).max(2147483647);
const variableKey = z.object({ kind: z.literal("variable"), event: name, form: name, field: name });

/** Only says what is meant. Whether the subject has it is checked against the data. */
export const refKey = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("drug"), medId: int }),
  z.object({ kind: z.literal("entry"), sourceForm: name, medIdx: int, medId: int }),
  variableKey,
]);

export const REFS_MAX = 20;
const refs = z.array(refKey).max(REFS_MAX, `Mention at most ${REFS_MAX} things in a comment.`);
const oneRefEach = (v: { body: string; refs: unknown[] }) => v.body.split(MENTION_CHAR).length - 1 === v.refs.length;
const REFS_MESSAGE = "The mentions don't match the text.";

const commentId = z.int().positive();

const path = z.string().max(2000);
const onItsPage = (v: { subjectId: string; path: string }) => isPageOf(v.subjectId, v.path);
const PATH_MESSAGE = "That page isn't about this subject.";

export const commentInput = z
  .object({ subjectId, body, refs, about: variableKey.nullable(), path })
  .refine(oneRefEach, REFS_MESSAGE)
  .refine(onItsPage, PATH_MESSAGE);

/** A flag, with or without a note. */
export const flagInput = z
  .object({ subjectId, note: z.object({ body, refs }).refine(oneRefEach, REFS_MESSAGE).nullable(), path })
  .refine(onItsPage, PATH_MESSAGE);

export const editInput = z.object({ commentId, body, refs }).refine(oneRefEach, REFS_MESSAGE);

export const commentIdInput = z.object({ commentId });
