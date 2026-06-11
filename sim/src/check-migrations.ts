// Smoke check: bootstrap stubs + apply ALL production migrations.
// Backend: default PGlite; `--pg`/`--embedded` for real Postgres; `--url=…`/DATABASE_URL.
import { openSimDb, applyMigrations } from "./db.ts";
import { backendFromArgs } from "./backend.ts";

const opts = backendFromArgs(process.argv.slice(2));
const { db, backend } = await openSimDb(opts);
console.log(`backend: ${backend.kind} (deep stack: ${backend.supportsDeepStack}) — bootstrap OK`);

const t0 = Date.now();
const res = await applyMigrations(db, { stopOnError: false });
console.log(`applied: ${res.applied.length}, patched: ${res.patched.length}, failed: ${res.failed.length} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
for (const f of res.failed) console.log(`\n--- FAILED: ${f.file}\n${f.error}`);

const tables = await db.query<{ n: string }>(
  "SELECT count(*)::text AS n FROM information_schema.tables WHERE table_schema = 'public'"
);
const fns = await db.query<{ n: string }>(
  "SELECT count(*)::text AS n FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace WHERE ns.nspname = 'public'"
);
console.log(`public tables: ${tables.rows[0].n}, public functions: ${fns.rows[0].n}`);
await backend.shutdown();
