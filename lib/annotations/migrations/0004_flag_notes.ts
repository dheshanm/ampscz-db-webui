import { type Kysely, sql } from "kysely";

/**
 * A flag can have a note, which is a comment like any other. This replaces "featured": what is still
 * featured becomes a flag with the caption as its note, or the note of the flag that is there already.
 * The table stays, for older code after a rollback.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table flags add column comment_id integer references comments (id)`.execute(db);

  // The same time for the flag and its note: that's how the thread knows that they belong together.
  await sql`
    with notes as (
      insert into comments (subject_id, author_id, body, path, created_at)
      select subject_id, featured_by, caption, path, featured_at from featured where removed_at is null
      returning id, subject_id, author_id, created_at
    ), noted as (
      update flags f set comment_id = n.id from notes n where n.subject_id = f.subject_id and f.cleared_at is null
      returning f.subject_id
    )
    insert into flags (subject_id, flagged_by, flagged_at, comment_id)
    select subject_id, author_id, created_at, id from notes where subject_id not in (select subject_id from noted)`.execute(db);
}
