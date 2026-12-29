/**
 * Drops the schema with everything that users wrote: flags, notes and their names. The app makes a new,
 * empty one at its next start. Nothing else in the database is touched. This can't be undone.
 *
 * Stop the app first. A version from before a change of the first migration would otherwise make its
 * old tables again, and the new version would leave those alone.
 *
 *   Development:  node --env-file=.env.local scripts/drop-schema.mjs webui_dev
 *   Production:   deploy/drop-schema.sh
 */
import { createInterface } from "node:readline/promises";
import pg from "pg";

const SCHEMAS = ["webui", "webui_dev"];

async function main() {
  const schema = process.argv[2];
  if (process.argv.length !== 3 || !SCHEMAS.includes(schema)) throw new Error(`Name the schema: ${SCHEMAS.join(" or ")}`);
  // The same as in lib/annotations/db.ts
  const connectionString = process.env.WEBUI_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Neither WEBUI_DATABASE_URL nor DATABASE_URL is set.");

  const db = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 5000,
    // Fails instead of waiting for a running app.
    options: "-c lock_timeout=5000",
    application_name: "ampscz-db-webui (drop schema)",
  });
  await db.connect();
  try {
    await drop(db, schema);
  } finally {
    await db.end();
  }
}

async function drop(db, schema) {
  const { rows: found } = await db.query(
    `select current_database() as database, current_user as role,
       pg_has_role(n.nspowner, 'usage') as owned,
       has_database_privilege(current_database(), 'create') as can_create
     from pg_namespace n where n.nspname = $1`,
    [schema],
  );
  if (found.length === 0) return console.log(`There is no schema ${schema}: nothing to do.`);
  const { database, role, owned, can_create } = found[0];
  if (!owned) throw new Error(`${role} doesn't own the schema ${schema}.`);
  if (!can_create) throw new Error(`${role} may not create schemas in ${database}, so the app couldn't make a new one.`);

  const { rows: tables } = await db.query(
    "select table_name as name from information_schema.tables where table_schema = $1 order by 1",
    [schema],
  );
  console.log(`Schema ${schema} in ${database} on ${db.host}:`);
  for (const { name } of tables) {
    const { rows } = await db.query(`select count(*)::int as n from ${db.escapeIdentifier(schema)}.${db.escapeIdentifier(name)}`);
    console.log(`  ${name.padEnd(24)} ${rows[0].n} ${rows[0].n === 1 ? "row" : "rows"}`);
  }

  const input = createInterface({ input: process.stdin, output: process.stdout });
  // Without an answer (Ctrl+D, or no terminal) the question would stay open.
  const closed = new Promise((resolve) => input.once("close", () => resolve("")));
  const answer = await Promise.race([input.question(`\nThis can't be undone. To drop it, type ${schema}: `), closed]);
  input.close();
  if (answer.trim() !== schema) throw new Error("Nothing was dropped.");

  await db.query(`drop schema ${db.escapeIdentifier(schema)} cascade`);
  console.log(`Dropped ${schema}. The app makes a new one at its next start.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
