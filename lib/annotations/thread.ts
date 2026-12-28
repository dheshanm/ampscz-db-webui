/** What the comment panel shows for a subject, oldest first. Times are ISO strings. */
import type { ThreadRef, VariableKey } from "./refs";

export interface ThreadComment {
  kind: "comment";
  id: number;
  authorId: string;
  author: string;
  /** U+FFFC stands for a mention, see ./comment-text.ts. */
  body: string;
  /** The mentions in `body`, in order, and what the comment is about (not `inline`). */
  refs: ThreadRef[];
  /** The page it was written on. */
  path: string;
  at: string;
  editedAt: string | null;
}

/** Someone set or cleared the flag. */
export interface ThreadFlag {
  kind: "flag";
  id: string;
  set: boolean;
  by: string;
  at: string;
}

export type ThreadItem = ThreadComment | ThreadFlag;

type VisitVariable = Pick<VariableKey, "event" | "field">;

/** Written beside this variable, or mentions it. */
export const isAbout = (c: ThreadComment, { event, field }: VisitVariable) =>
  c.refs.some(({ key }) => key.kind === "variable" && key.field === field && key.event === event);

/** "Ada Lovelace" -> "AL", "ada" -> "A" */
export function initials(name: string): string {
  const words = name.split(/[\s,.]+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words.at(-1)!] : words;
  return picked.map((w) => [...w][0].toUpperCase()).join("") || "?";
}
