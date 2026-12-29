/** What the panel shows for a subject, oldest first. Times are ISO strings. */
import type { ThreadRef, VariableKey } from "./refs";

export interface ThreadNote {
  kind: "note";
  id: number;
  authorId: string;
  author: string;
  /** U+FFFC stands for a mention, see ./note-text.ts. */
  body: string;
  /** The mentions in `body`, in order, and what the note is about (not `inline`). */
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

export type ThreadItem = ThreadNote | ThreadFlag;

export interface FlagRecord {
  id: number;
  by: string;
  byId: string;
  at: string;
  clearedBy: string | null;
  clearedAt: string | null;
  noteId: number | null;
}

/**
 * Notes and flags in one list. Setting a flag with a note is one entry, not two: both were saved
 * in one transaction, and so have the same time.
 */
export function toThread(notes: Omit<ThreadNote, "flagNote">[], flags: FlagRecord[]): ThreadItem[] {
  const flagOf = new Map(flags.flatMap((f) => (f.noteId === null ? [] : [[f.noteId, f]])));
  const setWith = new Set<number>();
  const items: ThreadItem[] = notes.map((c) => {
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
export const isAbout = (c: ThreadNote, { event, field }: VisitVariable) =>
  c.refs.some(({ key }) => key.kind === "variable" && key.field === field && key.event === event);

/**
 * What a note doesn't have to say again, because the item above it just did. `dayOf` a time depends on the time
 * zone of the reader. A change of the flag in between has a name of its own, so the next note says its author again.
 */
export function repeats(prev: ThreadItem | undefined, note: ThreadNote, dayOf: (iso: string) => string) {
  const author = prev?.kind === "note" && prev.authorId === note.authorId;
  return { author, day: author && dayOf(prev.at) === dayOf(note.at) };
}
