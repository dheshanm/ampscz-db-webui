import type { Migration } from "kysely/migration";
import * as m0001 from "./0001_users_flags_featured";
import * as m0002 from "./0002_comments";

/**
 * In order of their names. Listed here instead of read from the folder, which doesn't exist in the
 * Docker image.
 *
 * - Never change one that has been deployed: add another.
 * - Only add (tables, nullable columns): after a rollback, older code runs on the newer tables.
 * - Names are unqualified. The connection's search_path decides the schema.
 */
export const MIGRATIONS: Record<string, Migration> = {
  "0001_users_flags_featured": m0001,
  "0002_comments": m0002,
};
