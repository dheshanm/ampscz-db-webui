/** Open flags and numbers of comments, by subject ID. Times are ISO strings. */

export interface FlagMark {
  by: string;
  at: string;
  /** Why, if someone wrote it: a comment on the subject. */
  note: { id: number; text: string } | null;
}

export interface Marks {
  /** The latest first. */
  flags: Record<string, FlagMark>;
  comments: Record<string, number>;
}
