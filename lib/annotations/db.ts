import "server-only";

import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";
import { annotationSchema } from "./schema-name";
import type { AnnotationsDB } from "./tables";

/**
 * The only connection that can write. Its search_path is the app's own schema and nothing else, so
 * unqualified names can't reach a table of the pipeline. Forms data is read through `lib/db.ts`,
 * which stays read-only.
 *
 * Await `annotationsReady()` (./migrate) before using it: the tables may not exist yet.
 */
async function createPool() {
  const connectionString = process.env.WEBUI_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Neither WEBUI_DATABASE_URL nor DATABASE_URL is set (see .env.example)");

  return new Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 5000,
    options: `-c search_path=${annotationSchema(process.env)} -c statement_timeout=10000`,
    application_name: "ampscz-db-webui (annotations)",
  });
}

// Reuse one pool across dev hot-reloads, and across the bundles of the server.
const globalForDb = globalThis as unknown as { __ampsczAnnotationsDb?: Kysely<AnnotationsDB> };

export const annotationsDb: Kysely<AnnotationsDB> = (globalForDb.__ampsczAnnotationsDb ??= new Kysely<AnnotationsDB>({
  dialect: new PostgresDialect({ pool: createPool }),
}));
