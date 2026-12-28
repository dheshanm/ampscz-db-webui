import { type Kysely, sql } from "kysely";

/**
 * What comments refer to. `inline` ones stand in the text, in order of `position`: each is one
 * U+FFFC there. The other kind is what the whole comment is about.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table comment_refs (
      comment_id integer not null references comments (id),
      position integer not null,
      inline boolean not null,
      label text not null,
      kind text not null,
      med_id integer,
      source_form text,
      med_idx integer,
      event text,
      form text,
      field text,
      user_id text references users (id),
      read_at timestamptz,
      primary key (comment_id, position),
      check (case kind
        when 'drug' then med_id is not null
        when 'entry' then num_nonnulls(source_form, med_idx, med_id) = 3
        when 'variable' then num_nonnulls(event, form, field) = 3
        when 'person' then user_id is not null
        else false
      end)
    )`.execute(db);
}
