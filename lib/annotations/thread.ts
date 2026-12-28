/** What the comment panel shows for a subject, oldest first. Times are ISO strings. */

export interface ThreadComment {
  kind: "comment";
  id: number;
  authorId: string;
  author: string;
  body: string;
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

/** "Ada Lovelace" -> "AL", "ada" -> "A" */
export function initials(name: string): string {
  const words = name.split(/[\s,.]+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words.at(-1)!] : words;
  return picked.map((w) => [...w][0].toUpperCase()).join("") || "?";
}
