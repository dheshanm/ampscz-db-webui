/**
 * What the panel shows for a subject, oldest first. Times are ISO strings.
 * The interface calls comments "notes". Code, tables and links (`?comment=`) keep the older name.
 */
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
  /** Says why the subject is or was flagged: written while setting the flag, or added to it later. */
  flagNote: "set" | "added" | null;
}

/** Someone set the flag without a note, or cleared it. */
export interface ThreadFlag {
  kind: "flag";
  id: string;
  set: boolean;
  by: string;
  at: string;
}

export type ThreadItem = ThreadComment | ThreadFlag;

export interface FlagRecord {
  id: number;
  by: string;
  byId: string;
  at: string;
  clearedBy: string | null;
  clearedAt: string | null;
  commentId: number | null;
}

/**
 * Comments and flags in one list. Setting a flag with a note is one entry, not two: both were saved
 * in one transaction, and so have the same time.
 */
export function toThread(comments: Omit<ThreadComment, "flagNote">[], flags: FlagRecord[]): ThreadItem[] {
  const flagOf = new Map(flags.flatMap((f) => (f.commentId === null ? [] : [[f.commentId, f]])));
  const setWith = new Set<number>();
  const items: ThreadItem[] = comments.map((c) => {
    const flag = flagOf.get(c.id);
    if (!flag) return { ...c, flagNote: null };
    if (flag.at !== c.at || flag.byId !== c.authorId) return { ...c, flagNote: "added" };
    setWith.add(flag.id);
    return { ...c, flagNote: "set" };
  });
  for (const f of flags) {
    if (!setWith.has(f.id)) items.push({ kind: "flag", id: `flag-${f.id}`, set: true, by: f.by, at: f.at });
    if (f.clearedAt) items.push({ kind: "flag", id: `clear-${f.id}`, set: false, by: f.clearedBy ?? "", at: f.clearedAt });
  }
  return items.sort((a, b) => a.at.localeCompare(b.at));
}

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
