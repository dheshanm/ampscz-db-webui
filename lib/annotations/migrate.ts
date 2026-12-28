import "server-only";

import { sql } from "kysely";
import { Migrator } from "kysely/migration";
import { annotationsDb } from "./db";
import { MIGRATIONS } from "./migrations";
import { annotationSchema } from "./schema-name";

const LATEST = Object.keys(MIGRATIONS).sort().at(-1)!;

// On globalThis because instrumentation and the pages are separate bundles, each with its own copy
// of this module. `latest` makes a migration added during development run without a restart.
const globalForReady = globalThis as unknown as {
  __ampsczAnnotationsReady?: { latest: string; done: Promise<void>; failedAt?: number };
};

/** Every subject page asks. Without this pause, each would wait for the connection to time out. */
const RETRY_AFTER_MS = 30_000;

/**
 * Creates or updates the app's own tables, once per server. Throws if that isn't possible, and tries
 * again half a minute later: the database may only have been unreachable for a moment.
 */
export function annotationsReady(): Promise<void> {
  const current = globalForReady.__ampsczAnnotationsReady;
  const retry = current?.failedAt !== undefined && Date.now() - current.failedAt > RETRY_AFTER_MS;
  if (current?.latest === LATEST && !retry) return current.done;

  const entry: typeof current = { latest: LATEST, done: migrate() };
  globalForReady.__ampsczAnnotationsReady = entry;
  entry.done.catch(() => (entry.failedAt = Date.now()));
  return entry.done;
}

async function migrate(): Promise<void> {
  const schema = annotationSchema(process.env);

  // After a rollback the tables are newer than this code. Kysely would refuse, but migrations only add.
  const newer = (await executedMigrations(schema)).filter((name) => !(name in MIGRATIONS));
  if (newer.length > 0) {
    console.warn(`Schema ${schema} has migrations that this version doesn't know: ${newer.join(", ")}. Leaving it as it is.`);
    return;
  }

  const migrator = new Migrator({
    db: annotationsDb,
    provider: { getMigrations: async () => MIGRATIONS },
    migrationTableSchema: schema,
  });
  // Takes a lock in the database, so two servers starting together don't both do it.
  const { error, results = [] } = await migrator.migrateToLatest();
  for (const r of results) console.log(`Migration ${schema}.${r.migrationName}: ${r.status}`);
  if (error) throw error;
}

async function executedMigrations(schema: string): Promise<string[]> {
  const table = `${schema}.kysely_migration`;
  const exists = await sql<{ found: boolean }>`select to_regclass(${table}) is not null as found`.execute(annotationsDb);
  if (!exists.rows[0].found) return [];
  const { rows } = await sql<{ name: string }>`select name from ${sql.table(table)}`.execute(annotationsDb);
  return rows.map((r) => r.name);
}
