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
}

/** Like flags: at most one open row per subject. A changed caption is a new row. */
export interface FeaturedTable {
  id: Generated<number>;
  subject_id: string;
  caption: string;
  /** The page to show, e.g. the subject's Medications tab. */
  path: string;
  featured_by: string;
  featured_at: CreatedAt;
  removed_by: string | null;
  removed_at: Date | null;
}

export interface CommentsTable {
  id: Generated<number>;
  subject_id: string;
  author_id: string;
  body: string;
  /** The page it was written on. */
  path: string;
  created_at: CreatedAt;
  edited_at: Date | null;
  /** Hidden since then, but kept. */
  deleted_at: Date | null;
}

/** Tables of the app's own schema, created by ./migrations. */
export interface AnnotationsDB {
  users: UsersTable;
  flags: FlagsTable;
  featured: FeaturedTable;
  comments: CommentsTable;
}
