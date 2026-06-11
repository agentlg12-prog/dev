// Database bootstrap: a Db backend (PGlite or real Postgres — see backend.ts) +
// the REAL production migrations from supabase/migrations, lightly preprocessed
// so the Supabase managed extensions (pg_cron, pg_net, pgmq, vault, realtime)
// resolve to the faithful stubs in bootstrap.sql, and time flows from sim.clock.
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { getPatch } from "./compat.ts";
import { type Db, type BackendOptions, type OpenBackend, openBackend } from "./backend.ts";

export type { Db } from "./backend.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = join(HERE, "..", "..", "supabase", "migrations");

/** Rewrites Supabase-managed-platform SQL into its sim equivalent. */
export function preprocess(sql: string): string {
  let out = sql;
  // Managed extensions don't exist in PGlite — the stubs provide their surface.
  out = out.replace(
    /CREATE EXTENSION[^;]*?(pg_cron|pg_net|pgmq|supabase_vault)[^;]*;/gi,
    "-- [sim] stripped CREATE EXTENSION;"
  );
  // Realtime publications are infra-only, no business logic involved.
  out = out.replace(/ALTER PUBLICATION[\s\S]*?;/gi, "-- [sim] stripped ALTER PUBLICATION;");
  // Route every clock read through the controllable sim clock.
  // Negative lookbehind: leave already-qualified references (sim.now(),
  // pg_catalog.now()) untouched.
  out = out.replace(/(?<![\w.])now\s*\(\s*\)/gi, "sim.now()");
  out = out.replace(/(?<![\w.])current_date\b/gi, "(sim.now()::date)");
  return out;
}

export interface MigrationResult {
  applied: string[];
  patched: { file: string; reason: string; severity: string }[];
  failed: { file: string; error: string }[];
}

export interface SimDb {
  db: Db;
  backend: OpenBackend;
}

/**
 * Open a backend and lay down the sim environment (stubs + clock + grants).
 * Pass a BackendOptions to choose PGlite vs real Postgres; defaults to PGlite
 * for backward compatibility (createDb() with no args).
 */
export async function openSimDb(opts: BackendOptions = { kind: "pglite" }): Promise<SimDb> {
  const backend = await openBackend(opts);
  const bootstrap = readFileSync(join(HERE, "bootstrap.sql"), "utf8");
  await backend.db.exec(bootstrap);
  // On real Postgres lift the deep-query ceiling that caps PGlite at ~2k accounts.
  // The platform caps max_stack_depth at ~80% of the OS thread stack (e.g. 3584kB
  // on Windows, more on Linux), so try high → low and keep the best that sticks.
  if (backend.supportsDeepStack) {
    for (const depth of ["7MB", "6MB", "3500kB", "3MB", "2MB"]) {
      try { await backend.db.exec(`SET max_stack_depth = '${depth}';`); break; }
      catch { /* exceeds platform limit — try a smaller value */ }
    }
  }
  return { db: backend.db, backend };
}

/** Back-compat helper: PGlite-backed Db, environment applied. */
export async function createDb(): Promise<Db> {
  const { db } = await openSimDb({ kind: "pglite" });
  return db;
}

export async function applyMigrations(db: Db, opts: { stopOnError?: boolean } = {}): Promise<MigrationResult> {
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  const result: MigrationResult = { applied: [], patched: [], failed: [] };
  for (const file of files) {
    let sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    const patch = getPatch(file);
    if (patch) {
      sql = patch.apply(sql);
      result.patched.push({ file, reason: patch.reason, severity: patch.severity });
    }
    sql = preprocess(sql);
    try {
      await db.exec(sql);
      result.applied.push(file);
    } catch (e) {
      // exec may leave an aborted transaction open — clear it before continuing
      await db.exec("ROLLBACK;").catch(() => {});
      result.failed.push({ file, error: (e as Error).message });
      if (opts.stopOnError !== false) throw new Error(`Migration ${file} failed: ${(e as Error).message}`);
    }
  }
  return result;
}

/**
 * Hot-path indexes for the vectorized simulator. The per-day bulk queries filter
 * by item/claim status and test premium membership via EXISTS on subscriptions —
 * without these, those become seq scans repeated over ~1M rows (one slow tick can
 * burn minutes). Production has its own indexes; these only help the sim's
 * synthetic access pattern. Best-effort: ignore if an index already exists.
 */
export async function ensureSimIndexes(db: Db): Promise<void> {
  const ddl = [
    // sim-only churn flag on user_profiles (throwaway DB): dormant users drop out
    // of the daily active pool. Seq-scan filter, no index needed (the active
    // queries already full-scan with a random() predicate).
    "ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS sim_dormant boolean NOT NULL DEFAULT false",
    "CREATE INDEX IF NOT EXISTS sim_ix_subs_active ON public.subscriptions (user_id) WHERE status = 'active'",
    "CREATE INDEX IF NOT EXISTS sim_ix_items_status ON public.items (status)",
    "CREATE INDEX IF NOT EXISTS sim_ix_claims_status ON public.claims (status)",
    "CREATE INDEX IF NOT EXISTS sim_ix_claims_expires ON public.claims (expires_at) WHERE status = 'pending'",
    "CREATE INDEX IF NOT EXISTS sim_ix_payments_kind_at ON sim.payments (kind, at)",
    "CREATE INDEX IF NOT EXISTS sim_ix_burns_month_area ON public.token_burns (month_key, urban_area_id)",
  ];
  for (const sql of ddl) await db.exec(sql).catch(() => {});
}

/**
 * Sets the acting identity, like PostgREST does with a Supabase JWT.
 *  - userId != null → SET ROLE authenticated + JWT claim GUCs, so RLS policies
 *    and table-level GRANTs are enforced exactly as in production.
 *  - userId == null → service path (webhook / cron / edge function with the
 *    service role): runs as the superuser connection, which BYPASSRLS, mirroring
 *    how the service_role key skips RLS.
 * Discipline: every action must call this at entry; the session role persists
 * on PGlite's single connection until the next call.
 */
export async function actAs(db: Db, userId: string | null): Promise<void> {
  if (userId) {
    await db.query(
      `SELECT set_config('request.jwt.claim.sub', $1, false),
              set_config('request.jwt.claim.role', 'authenticated', false),
              set_config('request.jwt.claim.email', $2, false)`,
      [userId, `${userId}@sim.test`]
    );
    await db.exec("SET ROLE authenticated;");
  } else {
    await db.exec("RESET ROLE;");
    await db.query(
      `SELECT set_config('request.jwt.claim.sub', '', false),
              set_config('request.jwt.claim.role', 'service_role', false),
              set_config('request.jwt.claim.email', '', false)`
    );
  }
}

/** Convenience: act as the privileged service/system identity. */
export const actAsService = (db: Db) => actAs(db, null);

export async function getSimTime(db: Db): Promise<Date> {
  await actAs(db, null);
  const r = await db.query<{ t: string }>("SELECT t FROM sim.clock WHERE id = 1");
  return new Date(r.rows[0].t);
}

export async function setSimTime(db: Db, t: Date): Promise<void> {
  await actAs(db, null); // clock is system state — write as the privileged role
  await db.query("UPDATE sim.clock SET t = $1 WHERE id = 1", [t.toISOString()]);
}
