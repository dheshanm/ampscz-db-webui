import "server-only";

import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";
import type { DB } from "./db-types";

/**
 * Read-only Kysely instance.
 *
 * Every session is forced read-only at the Postgres level
 * (`default_transaction_read_only`), so even if DATABASE_URL points at a role
 * with write grants, this app cannot modify data. Prefer a dedicated
 * SELECT-only role anyway.
 */
function createDb() {
  return new Kysely<DB>({ dialect: new PostgresDialect({ pool: createPool }) });
}

/** Called by Kysely on the first query, not on import: `next build` loads this module without a DATABASE_URL. */
async function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set (see .env.example)");

  return new Pool({
    connectionString,
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    options: "-c default_transaction_read_only=on -c statement_timeout=30000",
    application_name: "ampscz-db-webui",
  });
}

// Reuse one pool across dev hot-reloads.
const globalForDb = globalThis as unknown as { __ampsczDb?: Kysely<DB> };

export const db: Kysely<DB> = globalForDb.__ampsczDb ?? createDb();
if (process.env.NODE_ENV !== "production") globalForDb.__ampsczDb = db;
