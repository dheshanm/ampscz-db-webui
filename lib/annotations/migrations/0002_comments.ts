import { type Kysely, sql } from "kysely";

/** Deleting only hides a comment (`deleted_at`). No foreign key for `subject_id`: see 0001. */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table comments (
      id integer generated always as identity primary key,
      subject_id text not null,
      author_id text not null references users (id),
      body text not null check (length(body) between 1 and 4000),
      path text not null,
      created_at timestamptz not null default now(),
      edited_at timestamptz,
      deleted_at timestamptz
    )`.execute(db);
  await sql`create index comments_subject on comments (subject_id, id)`.execute(db);
}
