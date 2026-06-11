// Orchestrates a full simulation run:
//   migrations → seed population → daily ticks (traffic, payments, jobs,
//   invariants) → policy calibration → report artifacts.
import { readFileSync } from "node:fs";
import { join, dirname, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { openSimDb, applyMigrations, actAsService } from "./db.ts";
import { backendFromArgs } from "./backend.ts";
import { Engine, type SimConfig } from "./engine.ts";
import { snapshot, persistSnapshot, summarize, type DailySnapshot } from "./stats.ts";
import { checkInvariants, checkDeflationKPI } from "./invariants.ts";
import { calibrate } from "./policylab.ts";
import { writeReports, type Finding } from "./report.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = argv.find((a) => !a.startsWith("--")) ?? "baseline"; // config name (first positional)
const configPath = isAbsolute(arg) ? arg : join(HERE, "..", "config", `${arg}.json`);
const cfg = JSON.parse(readFileSync(configPath, "utf8")) as SimConfig;
const backendOpts = backendFromArgs(argv);

const t0 = Date.now();
console.log(`▶ RE-KEY simulator — config "${cfg.name}", ${cfg.days} giorni, seed ${cfg.seed}, backend ${backendOpts.kind}`);

const { db, backend } = await openSimDb(backendOpts);
const mig = await applyMigrations(db, { stopOnError: false });
console.log(`  migrazioni: ${mig.applied.length} applicate, ${mig.patched.length} con patch di compat, ${mig.failed.length} fallite`);
if (mig.failed.length) {
  for (const f of mig.failed) console.log(`    ✗ ${f.file}: ${f.error}`);
  throw new Error("Migration replay failed — fix compat patches first.");
}

const engine = new Engine(db, cfg);
console.log(`  seed di ${cfg.initialUsers} utenti iniziali…`);
await engine.spawnUsers(cfg.initialUsers);

const daily: DailySnapshot[] = [];
const monthsSeen = new Set<string>();
const outDir = join(HERE, "..", "output", cfg.name);
let lastReportDay = -1;

// Generate the full report from the current DB state. Returns true on success.
// Called as a periodic checkpoint (DB healthy) and once at the end. Each call
// overwrites the artifacts, so the latest healthy checkpoint is always on disk —
// which makes the run robust to a PGlite stack-depth overrun at large scale.
async function emitReport(): Promise<boolean> {
  try {
    const policy = await calibrate(db, [...monthsSeen].sort());
    await actAsService(db);
    const fres = await db.query<Finding & { context: unknown }>(
      "SELECT severity, source, code, detail, sim_day, context FROM sim.findings ORDER BY array_position(ARRAY['critical','high','medium','low','info'], severity), sim_day"
    );
    const summary = await summarize(db, daily.length);
    writeReports(outDir, {
      config: { name: cfg.name, seed: cfg.seed, days: daily.length },
      summary, daily, policy, findings: fres.rows as Finding[], migrationPatches: mig.patched,
    });
    lastReportDay = daily.length - 1;
    return true;
  } catch (e) {
    console.log(`  (checkpoint report non riuscito: ${(e as Error).message.slice(0, 70)})`);
    return false;
  }
}

let stoppedEarly: string | null = null;

for (let day = 0; day < cfg.days; day++) {
  engine.day = day;
  try {
    await engine.tick();

    const snap = await snapshot(db, day, engine.date, cfg.pricing.premiumMonthlyEUR);
    await persistSnapshot(db, snap);
    daily.push(snap);

    await checkInvariants(db, day);

    const mk = `${engine.date.getUTCFullYear()}-${String(engine.date.getUTCMonth() + 1).padStart(2, "0")}`;
    monthsSeen.add(mk);
    await checkDeflationKPI(db, day, mk);
  } catch (e) {
    // A PGlite/WASM infra limit (stack depth at very large populations) must not
    // throw away the run: stop gracefully — the last checkpoint report is on disk.
    await db.exec("ROLLBACK;").catch(() => {});
    stoppedEarly = (e as Error).message;
    console.log(`\n⚠ Run interrotta al giorno ${day} per un limite dell'ambiente PGlite: ${stoppedEarly.slice(0, 90)}`);
    await emitReport(); // best effort; falls back to the last checkpoint if it fails
    break;
  }

  if (day % 10 === 0 || day === cfg.days - 1) {
    const snap = daily[daily.length - 1];
    console.log(
      `  giorno ${String(day).padStart(3)} | utenti ${String(snap.users).padStart(5)} | ` +
      `netto €${String(snap.revenue.netToDate).padStart(9)} | abbonati ${String(snap.activeSubscriptions).padStart(4)} | ` +
      `chiavi b/burn ${snap.keys.boughtToDate}/${snap.keys.burnedToDate} | defl ${snap.deflationIndexToDate}`
    );
    await emitReport(); // checkpoint while the DB is healthy
  }
}

if (!stoppedEarly) await emitReport();

console.log(
  stoppedEarly
    ? `\n✔ Report da ${daily.length}/${cfg.days} giorni (run interrotta; ultimo checkpoint sano: giorno ${lastReportDay}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`
    : `\n✔ Simulazione completata (${daily.length} giorni) in ${((Date.now() - t0) / 1000).toFixed(1)}s`
);
console.log(`  ${engine.state.agents.length} account sintetici simulati · report → ${join("sim", "output", cfg.name, "report.html")}`);
await backend.shutdown();
