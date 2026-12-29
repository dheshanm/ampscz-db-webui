/** Open flags and numbers of notes, by subject ID. Times are ISO strings. */

export interface FlagMark {
  by: string;
  at: string;
  /** Why, if someone wrote it: a note on the subject. */
  note: { id: number; text: string } | null;
}

export interface Marks {
  /** The latest first. */
  flags: Record<string, FlagMark>;
  notes: Record<string, number>;
}
