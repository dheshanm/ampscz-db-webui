/**
 * Fails if this repo's equivalence data files differ from the canonical copy in ampscz-formsdb.
 *
 * The two repos each read their own copy (lib/equivalents here, formsdb/equivalents there), so
 * a drug could silently get one factor in the pipeline and another in the web UI — which is exactly
 * how the hand-copied tables this replaced were able to diverge. `pnpm test:parity` would catch a
 * divergence that changes a stored measure; this catches the rest, including the citations.
 *
 *   pnpm equivalents:check              compare against ../ampscz-formsdb
 *   pnpm equivalents:check --write      copy this repo's files over the canonical ones
 *   FORMSDB_DIR=/path pnpm equivalents:check
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const HERE = resolve(import.meta.dirname, "..", "lib", "equivalents");
const THERE = resolve(
  process.env.FORMSDB_DIR ?? resolve(import.meta.dirname, "..", "..", "ampscz-formsdb"),
  "formsdb",
  "equivalents",
);
const write = process.argv.includes("--write");

const names = (dir) => {
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .sort();
  } catch (err) {
    console.error(`cannot read ${dir}: ${err.message}`);
    console.error("Set FORMSDB_DIR to the ampscz-formsdb checkout.");
    process.exit(2);
  }
};

const here = names(HERE);
const there = names(THERE);
const problems = [];

for (const f of here) if (!there.includes(f)) problems.push(`${f}: missing from ${THERE}`);
for (const f of there) if (!here.includes(f)) problems.push(`${f}: missing from ${HERE}`);

for (const f of here.filter((f) => there.includes(f))) {
  const a = readFileSync(join(HERE, f), "utf8");
  const b = readFileSync(join(THERE, f), "utf8");
  if (a === b) continue;
  if (write) {
    writeFileSync(join(THERE, f), a);
    console.log(`updated ${join(THERE, f)}`);
    continue;
  }
  // Point at the first differing entry rather than the first differing byte: more useful in review.
  let detail = "";
  try {
    const ea = JSON.parse(a).entries ?? [];
    const eb = JSON.parse(b).entries ?? [];
    const keys = [...new Set([...ea, ...eb].map((e) => String(e.key)))];
    const diffs = keys
      .filter((k) => {
        const x = ea.find((e) => String(e.key) === k);
        const y = eb.find((e) => String(e.key) === k);
        return x?.value !== y?.value;
      })
      .map((k) => {
        const x = ea.find((e) => String(e.key) === k);
        const y = eb.find((e) => String(e.key) === k);
        return `${k}: webui ${x?.value ?? "absent"} vs formsdb ${y?.value ?? "absent"}`;
      });
    detail = diffs.length ? ` — values differ: ${diffs.join("; ")}` : " — metadata differs (values agree)";
  } catch {
    detail = " — and at least one file is not valid JSON";
  }
  problems.push(`${basename(f)}: differs${detail}`);
}

if (problems.length) {
  console.error("Equivalence data files are out of sync:\n");
  for (const p of problems) console.error(`  ${p}`);
  console.error(`\n  webui:   ${HERE}\n  formsdb: ${THERE}\n`);
  console.error("Reconcile them, then re-run. `pnpm equivalents:check --write` copies this repo's files over.");
  process.exit(1);
}

console.log(`equivalence data files in sync (${here.length} files)\n  webui:   ${HERE}\n  formsdb: ${THERE}`);
