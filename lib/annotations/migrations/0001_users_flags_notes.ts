import { type Kysely, sql } from "kysely";

/**
 * `subject_id` has no foreign key on purpose: the pipeline deletes rows from public.subjects, which
 * a key would either prevent or answer by deleting what people wrote.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table users (
      id text primary key,
      name text not null,
      email text,
      created_at timestamptz not null default now()
    )`.execute(db);

  // Deleting only hides a note (`deleted_at`).
  await sql`
    create table notes (
      id integer generated always as identity primary key,
      subject_id text not null,
      author_id text not null references users (id),
      body text not null check (length(body) between 1 and 4000),
      path text not null,
      created_at timestamptz not null default now(),
      edited_at timestamptz,
      deleted_at timestamptz
    )`.execute(db);
  await sql`create index notes_subject on notes (subject_id, id)`.execute(db);

  // What notes refer to. `inline` ones stand in the text, in order of `position`: each is one U+FFFC
  // there. The other kind is what the whole note is about.
  await sql`
    create table note_refs (
      note_id integer not null references notes (id),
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
      primary key (note_id, position),
      check (case kind
        when 'drug' then med_id is not null
        when 'entry' then num_nonnulls(source_form, med_idx, med_id) = 3
        when 'variable' then num_nonnulls(event, form, field) = 3
        else false
      end)
    )`.execute(db);

  // A flag's note says why it was set. Cleared flags are the history.
  await sql`
    create table flags (
      id integer generated always as identity primary key,
      subject_id text not null,
      flagged_by text not null references users (id),
      flagged_at timestamptz not null default now(),
      cleared_by text references users (id),
      cleared_at timestamptz,
      note_id integer references notes (id),
      check ((cleared_by is null) = (cleared_at is null))
    )`.execute(db);
  await sql`create unique index flags_one_open on flags (subject_id) where cleared_at is null`.execute(db);
  await sql`create index flags_subject on flags (subject_id)`.execute(db);
}
