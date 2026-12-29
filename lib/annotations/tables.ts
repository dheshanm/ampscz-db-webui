import type { ColumnType, Generated } from "kysely";

/** Set by the database when the row is inserted. */
type CreatedAt = ColumnType<Date, never, never>;

/** Everyone who has signed in or written something. */
export interface UsersTable {
  /** The sign-in provider's ID (`sub`), or "guest" when sign-in is off. */
  id: string;
  name: string;
  email: string | null;
  created_at: CreatedAt;
}

/** At most one row per subject is open (`cleared_at` is null). The closed ones are its history. */
export interface FlagsTable {
  id: Generated<number>;
  subject_id: string;
  flagged_by: string;
  flagged_at: CreatedAt;
  cleared_by: string | null;
  cleared_at: Date | null;
  /** Why it was set: a note, by whoever wrote one first. */
  note_id: number | null;
}

export interface NotesTable {
  id: Generated<number>;
  subject_id: string;
  author_id: string;
  /** U+FFFC stands for a mention, see ./note-text.ts. */
  body: string;
  /** The page it was written on. */
  path: string;
  created_at: CreatedAt;
  edited_at: Date | null;
  /** Hidden since then, but kept. */
  deleted_at: Date | null;
}

/** What a note refers to. Which of the nullable columns are filled in depends on `kind`. */
export interface NoteRefsTable {
  note_id: number;
  /** 0: what the note is about. From 1: mentions, in the order of the text. */
  position: number;
  inline: boolean;
  /** As it was called when the note was written. */
  label: string;
  kind: "drug" | "entry" | "variable";
  med_id: number | null;
  source_form: string | null;
  med_idx: number | null;
  event: string | null;
  form: string | null;
  field: string | null;
}

/** Tables of the app's own schema, created by ./migrations. */
export interface AnnotationsDB {
  users: UsersTable;
  flags: FlagsTable;
  notes: NotesTable;
  note_refs: NoteRefsTable;
}
