// Runner for the vectorized economic simulator (scales to 1M+ accounts).
// Always uses a real Postgres backend. Usage:
//   node src/vec-main.ts vec-1m            (embedded Postgres)
//   DATABASE_URL=… node src/vec-main.ts vec-1m
import { readFileSync } from "node:fs";
import { join, dirname, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { openSimDb, applyMigrations, ensureSimIndexes } from "./db.ts";
import { backendFromArgs } from "./backend.ts";
import { VectorEngine, type VecConfig } from "./vectorized.ts";
import { snapshot, persistSnapshot, summarize, type DailySnapshot } from "./stats.ts";
import { checkInvariants, checkDeflationKPI } from "./invariants.ts";
import { calibrate } from "./policylab.ts";
import { writeReports, type Finding } from "./report.ts";
import { actAsService } from "./db.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = argv.find((a) => !a.startsWith("--")) ?? "vec-1m";
const cfg = JSON.parse(readFileSync(isAbsolute(arg) ? arg : join(HERE, "..", "config", `${arg}.json`), "utf8")) as VecConfig;

// Vectorized scale needs real Postgres; default to embedded if none requested.
let backendOpts = backendFromArgs(argv);
if (backendOpts.kind === "pglite") backendOpts = { kind: "embedded" };

const SNAP_EVERY = Number(argv.find((a) => a.startsWith("--snap="))?.slice(7) ?? 5);
const t0 = Date.now();
console.log(`▶ RE-KEY vectorized sim — "${cfg.name}", ${cfg.days} giorni, target ~${(cfg.initialUsers + cfg.dailyNewUsers * cfg.days).toLocaleString("it-IT")} account, backend ${backendOpts.kind}`);

const { db, backend } = await openSimDb(backendOpts);
const mig = await applyMigrations(db, { stopOnError: false });
console.log(`  migrazioni: ${mig.applied.length} applicate, ${mig.patched.length} patch, ${mig.failed.length} fallite (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
if (mig.failed.length) { for (const f of mig.failed) console.log(`    ✗ ${f.file}: ${f.error}`); throw new Error("migrations failed"); }
await ensureSimIndexes(db); // hot-path indexes so 1M-scale ticks stay fast

const engine = new VectorEngine(db, cfg);
const outDir = join(HERE, "..", "output", cfg.name);
console.log(`  seed iniziale di ${cfg.initialUsers.toLocaleString("it-IT")} account…`);
const ts = Date.now();
engine.date = new Date(cfg.startDate);
await import("./db.ts").then(({ setSimTime }) => setSimTime(db, new Date(cfg.startDate)));
await engine.spawnUsers(cfg.initialUsers);
console.log(`  seed completato in ${((Date.now() - ts) / 1000).toFixed(1)}s`);

const daily: DailySnapshot[] = [];
const monthsSeen = new Set<string>();

async function emitReport(): Promise<void> {
  try {
    const policy = await calibrate(db, [...monthsSeen].sort());
    await actAsService(db);
    const fres = await db.query<Finding>(
      "SELECT severity, source, code, detail, sim_day, context FROM sim.findings ORDER BY array_position(ARRAY['critical','high','medium','low','info'], severity), sim_day"
    );
    const summary = await summarize(db, daily.length);
    writeReports(outDir, {
      config: { name: cfg.name, seed: cfg.seed, days: daily.length },
      summary, daily, policy, findings: fres.rows as Finding[], migrationPatches: mig.patched,
    });
  } catch (e) {
    console.log(`  (report checkpoint non riuscito: ${(e as Error).message.slice(0, 80)})`);
  }
}

for (let day = 0; day < cfg.days; day++) {
  engine.day = day;
  const td = Date.now();
  await engine.tick();
  monthsSeen.add(`${engine.date.getUTCFullYear()}-${String(engine.date.getUTCMonth() + 1).padStart(2, "0")}`);

  if (day % SNAP_EVERY === 0 || day === cfg.days - 1) {
    const snap = await snapshot(db, day, engine.date, cfg.pricing.premiumMonthlyEUR);
    await persistSnapshot(db, snap);
    daily.push(snap);
    await checkInvariants(db, day);
    await checkDeflationKPI(db, day, engine.date.toISOString().slice(0, 7));
    console.log(
      `  g${String(day).padStart(2)} | utenti ${snap.users.toLocaleString("it-IT").padStart(9)} | ` +
      `netto €${snap.revenue.netToDate.toLocaleString("it-IT").padStart(11)} | abb ${String(snap.activeSubscriptions).padStart(6)} | ` +
      `chiavi b/burn ${snap.keys.boughtToDate}/${snap.keys.burnedToDate} | defl ${snap.deflationIndexToDate} | ${((Date.now() - td) / 1000).toFixed(1)}s/tick`
    );
    await emitReport();
  }
}

await emitReport();
const summary = await summarize(db, daily.length);
console.log(`\n✔ Vettorizzata completata (${cfg.days} giorni) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`  ${summary.finalUsers.toLocaleString("it-IT")} account · lordo €${summary.totalGrossEUR.toLocaleString("it-IT")} · netto €${summary.totalNetEUR.toLocaleString("it-IT")} · MRR €${summary.finalMRR.toLocaleString("it-IT")}`);
console.log(`  scambi ${summary.exchanges.completed.toLocaleString("it-IT")} (${(summary.exchanges.completionRate * 100).toFixed(0)}%) · chiavi bruciate ${summary.keys.burned.toLocaleString("it-IT")} · indice deflazionario ${summary.deflationIndex}`);
console.log(`  report → ${join("sim", "output", cfg.name, "report.html")}`);
await backend.shutdown();
