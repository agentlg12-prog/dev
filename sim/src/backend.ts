// Database backend abstraction so the same simulator code runs on either:
//   * PGlite      — in-process Postgres (WASM). Zero setup, but a fixed WASM
//                   stack caps it at ~2k accounts. Great for quick bug runs.
//   * real Postgres — embedded-postgres (downloads real PG binaries, no Docker)
//                   or any DATABASE_URL (your Docker container, a Supabase
//                   branch, …). No stack ceiling, scales to millions of rows.
//
// Both expose the same minimal surface the simulator uses: query/exec/close.
// We keep ONE connection (not a pool) so session state — SET ROLE and the
// request.jwt.claim.* GUCs that actAs() sets — persists exactly like in PGlite.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

export type BackendKind = "pglite" | "embedded" | "url";

export interface BackendOptions {
  kind: BackendKind;
  /** for kind="url" */
  url?: string;
  /** for kind="embedded": tcp port + whether to keep the data dir */
  port?: number;
}

export interface OpenBackend {
  db: Db;
  kind: BackendKind;
  /** real-Postgres backends can lift max_stack_depth (native OS stack is large) */
  supportsDeepStack: boolean;
  shutdown: () => Promise<void>;
}

export async function openBackend(opts: BackendOptions): Promise<OpenBackend> {
  if (opts.kind === "pglite") return openPglite();
  if (opts.kind === "url") return openUrl(opts.url!);
  // random high port avoids collisions with a lingering embedded instance
  return openEmbedded(opts.port ?? 50000 + Math.floor(Math.random() * 10000));
}

async function openPglite(): Promise<OpenBackend> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite();
  const db: Db = {
    query: (sql, params) => pg.query(sql, params as unknown[]) as Promise<{ rows: never[] }>,
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  return { db, kind: "pglite", supportsDeepStack: false, shutdown: () => pg.close() };
}

/** Wrap a connected node-postgres Client as a Db. */
function wrapPgClient(client: { query: Function; end: () => Promise<void> }): Db {
  return {
    query: (sql, params) =>
      (params && params.length
        ? client.query(sql, params)
        : client.query(sql)) as Promise<{ rows: never[] }>,
    // node-postgres simple-query protocol runs multi-statement scripts (no params).
    exec: async (sql) => { await client.query(sql); },
    close: () => client.end(),
  };
}

async function openUrl(url: string): Promise<OpenBackend> {
  const { Client } = await import("pg");
  const client = new Client({ connectionString: url });
  await client.connect();
  const db = wrapPgClient(client as unknown as { query: Function; end: () => Promise<void> });
  return { db, kind: "url", supportsDeepStack: true, shutdown: () => client.end() };
}

async function openEmbedded(port: number): Promise<OpenBackend> {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const dir = mkdtempSync(join(tmpdir(), "rekey-pg-"));
  // Force UTF8 + C locale: the host is Italian Windows (WIN1252), but the
  // migrations contain UTF-8 chars (→ ≈ ∈ …) in comments that WIN1252 can't store.
  const mkPg = (p: number) => new EmbeddedPostgres({
    databaseDir: dir, user: "postgres", password: "postgres", port: p, persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    // Throwaway sim DB → durability off for speed. Do NOT raise log_min_messages:
    // embedded-postgres detects readiness by reading the "ready to accept
    // connections" startup log line, so suppressing logs hangs start() forever.
    postgresFlags: ["-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off"],
  });
  let pg = mkPg(port);
  await pg.initialise();
  // A leftover instance can still hold the port → retry start on a fresh port.
  for (let attempt = 0; ; attempt++) {
    try { await pg.start(); break; }
    catch (e) {
      if (attempt >= 4) throw e;
      port = 50000 + Math.floor(Math.random() * 10000);
      pg = mkPg(port);
    }
  }
  const client = pg.getPgClient();
  await client.connect();
  const db = wrapPgClient(client as unknown as { query: Function; end: () => Promise<void> });
  const shutdown = async () => {
    try { await client.end(); } catch { /* already closed */ }
    try { await pg.stop(); } catch { /* already stopped */ }
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  };
  return { db, kind: "embedded", supportsDeepStack: true, shutdown };
}

/** Resolve a backend from CLI/env: --pg / --url=… / default pglite. */
export function backendFromArgs(argv: string[]): BackendOptions {
  const url = process.env.DATABASE_URL || argv.find((a) => a.startsWith("--url="))?.slice(6);
  if (url) return { kind: "url", url };
  if (argv.includes("--pg") || argv.includes("--embedded")) return { kind: "embedded" };
  return { kind: "pglite" };
}
