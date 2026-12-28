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

  await sql`
    create table flags (
      id integer generated always as identity primary key,
      subject_id text not null,
      flagged_by text not null references users (id),
      flagged_at timestamptz not null default now(),
      cleared_by text references users (id),
      cleared_at timestamptz,
      check ((cleared_by is null) = (cleared_at is null))
    )`.execute(db);
  await sql`create unique index flags_one_open on flags (subject_id) where cleared_at is null`.execute(db);
  await sql`create index flags_subject on flags (subject_id)`.execute(db);

  await sql`
    create table featured (
      id integer generated always as identity primary key,
      subject_id text not null,
      caption text not null check (length(caption) between 1 and 200),
      path text not null,
      featured_by text not null references users (id),
      featured_at timestamptz not null default now(),
      removed_by text references users (id),
      removed_at timestamptz,
      check ((removed_by is null) = (removed_at is null))
    )`.execute(db);
  await sql`create unique index featured_one_open on featured (subject_id) where removed_at is null`.execute(db);
}
