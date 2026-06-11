// Local web dashboard to configure, launch, and watch RE-KEY simulations.
// Pure Node (no extra deps): an HTTP server that writes a config, spawns the
// chosen engine (vectorized or fidelity), streams progress from the on-disk
// report.json checkpoints, and serves the generated report.html.
//
//   node src/dashboard.ts          → http://localhost:8090
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync, openSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const CONFIG_DIR = join(ROOT, "config");
const OUTPUT_DIR = join(ROOT, "output");
const PORT = Number(process.env.PORT ?? 8090);

interface RunHandle { proc: ChildProcess; engine: string; startedAt: number; logPath: string; }
const running = new Map<string, RunHandle>();

const json = (res: ServerResponse, code: number, body: unknown) => {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}

function safeName(s: string): string {
  return String(s || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60) || "run";
}

// ---- config builders ----
function vectorizedConfig(p: Record<string, number | string>) {
  const n = (k: string, d: number) => Number(p[k] ?? d);
  return {
    name: safeName(String(p.name)),
    seed: n("seed", 42),
    startDate: "2026-07-01T00:00:00Z",
    days: n("days", 90),
    initialUsers: n("initialUsers", 200000),
    growthMode: p.growthMode === "rate" ? "rate" : "absolute",
    dailyNewUsers: n("dailyNewUsers", 9000),
    dailyGrowthPct: n("dailyGrowthPct", 2),
    pricing: {
      basePriceEUR: n("basePriceEUR", 0.99),
      packs: {
        token_1: { keys: 1, discount: 0, weight: n("w1", 50) },
        token_5: { keys: 5, discount: n("d5", 0.1), weight: n("w5", 22) },
        token_10: { keys: 10, discount: n("d10", 0.15), weight: n("w10", 20) },
        token_20: { keys: 20, discount: n("d20", 0.25), weight: n("w20", 8) },
      },
      premiumMonthlyEUR: n("premiumMonthlyEUR", 4.99),
      stripeFeePct: n("stripeFeePct", 0.015),
      stripeFeeFixedEUR: n("stripeFeeFixedEUR", 0.25),
    },
    rates: {
      dailyActiveFrac: n("dailyActiveFrac", 0.22),
      publishFrac: n("publishFrac", 0.1),
      claimFrac: n("claimFrac", 0.16),
      proactiveBuyFrac: n("proactiveBuyFrac", 0.022),
      subscribeFrac: n("subscribeFrac", 0.004),
      premiumCapFrac: n("premiumCapFrac", 0.06),
      completeFrac: n("completeFrac", 0.82),
      cancelFrac: n("cancelFrac", 0.07),
      ghostOwnerFrac: n("ghostOwnerFrac", 0.1),
      chargebackFrac: n("chargebackFrac", 0.002),
      monthlySubChurnFrac: n("monthlySubChurnFrac", 0.07),
      payerFrac: n("payerFrac", 1),
      dailyChurnFrac: n("dailyChurnFrac", 0),
    },
  };
}

function fidelityConfig(p: Record<string, number | string>) {
  const base = JSON.parse(readFileSync(join(CONFIG_DIR, "baseline.json"), "utf8"));
  const n = (k: string, d: number) => Number(p[k] ?? d);
  base.name = safeName(String(p.name));
  base.seed = n("seed", 42);
  base.days = n("days", 90);
  base.initialUsers = n("initialUsers", 300);
  base.dailyNewUsers = { from: n("dailyFrom", 20), to: n("dailyTo", 60) };
  base.pricing.basePriceEUR = n("basePriceEUR", 0.99);
  base.pricing.premiumMonthlyEUR = n("premiumMonthlyEUR", 4.99);
  base.chargebackProb = n("chargebackFrac", 0.002);
  base.monthlySubChurnProb = n("monthlySubChurnFrac", 0.07);
  return base;
}

// ---- run lifecycle ----
function launch(engine: string, backend: string, cfg: { name: string }): void {
  const name = cfg.name;
  writeFileSync(join(CONFIG_DIR, `${name}.json`), JSON.stringify(cfg, null, 2));
  const logPath = join(OUTPUT_DIR, `${name}.log`);
  const script = engine === "fidelity" ? "src/main.ts" : "src/vec-main.ts";
  const args = [script, name];
  if (engine === "fidelity" && backend !== "pglite") args.push("--pg");
  const out = openSync(logPath, "w");
  const proc = spawn(process.execPath, args, { cwd: ROOT, stdio: ["ignore", out, out] });
  running.set(name, { proc, engine, startedAt: Date.now(), logPath });
  proc.on("exit", () => running.delete(name));
}

function listRuns(): unknown[] {
  if (!existsSync(OUTPUT_DIR)) return [];
  return readdirSync(OUTPUT_DIR)
    .filter((d) => statSync(join(OUTPUT_DIR, d)).isDirectory())
    .map((name) => {
      const reportPath = join(OUTPUT_DIR, name, "report.json");
      let summary: Record<string, unknown> | null = null, day = 0, mtime = 0;
      if (existsSync(reportPath)) {
        try {
          const d = JSON.parse(readFileSync(reportPath, "utf8"));
          const last = d.daily?.[d.daily.length - 1];
          day = last?.simDay ?? 0;
          summary = {
            users: last?.users, netEUR: d.summary?.totalNetEUR, grossEUR: d.summary?.totalGrossEUR,
            deflation: d.summary?.deflationIndex, days: d.config?.days,
            keysBought: d.summary?.keys?.bought, keysBurned: d.summary?.keys?.burned,
            findings: d.summary?.findings?.bySeverity ?? {},
          };
          mtime = statSync(reportPath).mtimeMs;
        } catch { /* partial */ }
      }
      return { name, running: running.has(name), day, mtime, summary };
    })
    .sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
}

function statusOf(name: string): unknown {
  const reportPath = join(OUTPUT_DIR, name, "report.json");
  let daily: unknown[] = [], summary: unknown = null;
  if (existsSync(reportPath)) {
    try { const d = JSON.parse(readFileSync(reportPath, "utf8")); daily = d.daily ?? []; summary = d.summary ?? null; } catch { /* partial */ }
  }
  let logTail = "";
  const logPath = join(OUTPUT_DIR, `${name}.log`);
  if (existsSync(logPath)) {
    const txt = readFileSync(logPath, "utf8").split("\n").filter((l) => /g\s?\d|migrazion|seed|completat|account ·|✗|Error|⚠/.test(l));
    logTail = txt.slice(-12).join("\n");
  }
  return { name, running: running.has(name), daily, summary, logTail };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  try {
    if (req.method === "GET" && url.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(PAGE);
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/runs") return json(res, 200, listRuns());
    if (req.method === "GET" && url.pathname === "/api/status") return json(res, 200, statusOf(safeName(url.searchParams.get("name") ?? "")));
    if (req.method === "GET" && url.pathname === "/api/report") {
      const name = safeName(url.searchParams.get("name") ?? "");
      const p = join(OUTPUT_DIR, name, "report.html");
      if (!existsSync(p)) { res.writeHead(404); res.end("report non ancora pronto"); return; }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(readFileSync(p));
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/run") {
      const body = (await readBody(req)) as { engine?: string; backend?: string; params?: Record<string, number | string> };
      const engine = body.engine === "fidelity" ? "fidelity" : "vectorized";
      const params = body.params ?? {};
      if (!params.name) params.name = `run-${Date.now().toString(36)}`;
      const cfg = engine === "fidelity" ? fidelityConfig(params) : vectorizedConfig(params);
      if (running.has(cfg.name)) return json(res, 409, { error: "una run con questo nome è già in corso" });
      launch(engine, String(body.backend ?? "embedded"), cfg);
      return json(res, 200, { name: cfg.name, engine });
    }
    if (req.method === "POST" && url.pathname === "/api/stop") {
      const name = safeName(url.searchParams.get("name") ?? "");
      const h = running.get(name);
      if (h) { try { h.proc.kill(); } catch { /* */ } running.delete(name); }
      return json(res, 200, { stopped: name });
    }
    res.writeHead(404); res.end("not found");
  } catch (e) {
    json(res, 500, { error: (e as Error).message });
  }
});

server.listen(PORT, () => console.log(`▶ RE-KEY dashboard → http://localhost:${PORT}`));

// ---------------------------------------------------------------------------
const PAGE = /* html */ `<!doctype html><html lang="it"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>RE-KEY · Dashboard simulazioni</title>
<style>
 :root{--bg:#0f172a;--card:#fff;--bd:#e2e8f0;--mut:#64748b;--accent:#2563eb;--ok:#16a34a}
 *{box-sizing:border-box} body{margin:0;font-family:system-ui,Segoe UI,Roboto,sans-serif;background:#f1f5f9;color:#0f172a}
 header{background:var(--bg);color:#fff;padding:16px 24px} header h1{margin:0;font-size:18px} header p{margin:3px 0 0;color:#94a3b8;font-size:13px}
 main{max-width:1180px;margin:0 auto;padding:20px;display:grid;grid-template-columns:380px 1fr;gap:20px}
 @media(max-width:900px){main{grid-template-columns:1fr}}
 .card{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:16px;margin-bottom:16px}
 h2{font-size:15px;margin:0 0 12px} h3{font-size:13px;color:var(--mut);margin:14px 0 8px;text-transform:uppercase;letter-spacing:.04em}
 label{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;margin:6px 0}
 label span{color:#334155} input,select{border:1px solid var(--bd);border-radius:7px;padding:6px 8px;font-size:13px;width:120px;text-align:right}
 select{width:100%;text-align:left}
 .row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
 button{background:var(--accent);color:#fff;border:0;border-radius:8px;padding:10px 14px;font-size:14px;font-weight:600;cursor:pointer;width:100%}
 button:disabled{opacity:.5;cursor:default} button.ghost{background:#fff;color:var(--accent);border:1px solid var(--accent)}
 button.stop{background:#dc2626} .small{width:auto;padding:5px 10px;font-size:12px}
 table{width:100%;border-collapse:collapse;font-size:13px} th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #eef2f7} th{color:var(--mut);font-weight:600}
 .pill{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:600}
 .pill.run{background:#dbeafe;color:#1d4ed8} .pill.done{background:#dcfce7;color:#15803d}
 .muted{color:var(--mut);font-size:12px} pre{background:#0f172a;color:#cbd5e1;padding:10px;border-radius:8px;font-size:11px;overflow:auto;max-height:200px;margin:0}
 .kpi{display:flex;gap:14px;flex-wrap:wrap;margin:10px 0} .kpi div{background:#f8fafc;border:1px solid var(--bd);border-radius:8px;padding:8px 12px}
 .kpi b{display:block;font-size:17px} .kpi small{color:var(--mut)}
 .bar{height:6px;background:#e2e8f0;border-radius:3px;overflow:hidden;margin-top:6px}.bar i{display:block;height:100%;background:var(--accent)}
 details{margin-top:8px} summary{cursor:pointer;font-size:13px;color:var(--accent)}
</style></head><body>
<header><h1>RE-KEY · Dashboard simulazioni</h1><p>Configura i parametri, lancia il simulatore, guarda il progresso e apri il report.</p></header>
<main>
 <div>
  <div class="card">
   <h2>Nuova simulazione</h2>
   <label><span>Motore</span><select id="engine" onchange="onEngine()">
     <option value="vectorized">Vettorizzato — scala a 1M (Postgres)</option>
     <option value="fidelity">Fedeltà — bug + RPC reali</option>
   </select></label>
   <label><span>Backend</span><select id="backend">
     <option value="embedded">Postgres reale (embedded)</option>
     <option value="pglite">PGlite (solo fedeltà, ~2k)</option>
   </select></label>
   <div class="row2">
     <label><span>Nome</span><input id="name" placeholder="auto"></label>
     <label><span>Seed</span><input id="seed" type="number" value="42"></label>
   </div>
   <div class="row2">
     <label title="Durata della simulazione in giorni"><span>Giorni</span><input id="days" type="number" value="90"></label>
     <label title="Numero di account presenti al giorno 0"><span>Utenti iniziali</span><input id="initialUsers" type="number" value="200000"></label>
   </div>

   <h3>Crescita utenza</h3>
   <div id="vecRates2">
   <label title="Assoluta = N nuovi utenti fissi al giorno · A tasso % = crescita giornaliera composta sul totale attivo"><span>Modalità crescita</span>
     <select id="growthMode" onchange="onGrowth()"><option value="absolute">Assoluta (N/giorno)</option><option value="rate">Tasso % composto</option></select></label>
   <div id="growAbs" class="row2">
     <label title="Nuovi account ogni giorno (numero fisso)"><span>Nuovi/giorno</span><input id="dailyNewUsers" type="number" value="9000"></label>
     <label><span></span><span class="muted">target ≈ iniziali + N×giorni</span></label>
   </div>
   <div id="growRate" class="row2" style="display:none">
     <label title="Crescita giornaliera composta: ogni giorno arrivano questa % di nuovi utenti rispetto alla base attiva"><span>Crescita %/giorno</span><input id="dailyGrowthPct" type="number" step="0.1" value="2"></label>
     <label><span></span><span class="muted">composto sulla base attiva</span></label>
   </div>
   <label title="Quota di utenti free che diventa dormiente (smette di essere attiva) ogni giorno. 0 = nessun abbandono"><span>Churn free /giorno</span><input id="dailyChurnFrac" type="number" step="0.001" value="0"></label>
   </div>
   <div id="fidScale" class="row2" style="display:none">
     <label><span>Nuovi/g min</span><input id="dailyFrom" type="number" value="20"></label>
     <label><span>Nuovi/g max</span><input id="dailyTo" type="number" value="60"></label>
   </div>

   <h3>Conversione & monetizzazione</h3>
   <div id="vecRates3">
   <div class="row2">
     <label title="Tetto di conversione: quota MASSIMA di utenti che potranno mai pagare (gli altri restano sempre free). La conversione reale risulta ≤ questo valore. 1 = nessun tetto"><span>Tetto conversione</span><input id="payerFrac" type="number" step="0.01" value="1"></label>
     <label title="Quota di utenti attivi che compra chiavi 'a scorta' anche prima di averne bisogno (stocker/whale). Alza il rapporto comprate/bruciate"><span>Compra a scorta</span><input id="proactiveBuyFrac" type="number" step="0.001" value="0.022"></label>
   </div>
   <div class="row2">
     <label title="Quota di utenti che si abbona a premium ogni giorno"><span>Abbona /giorno</span><input id="subscribeFrac" type="number" step="0.001" value="0.004"></label>
     <label title="Penetrazione premium massima: la % di abbonati non supera questo tetto"><span>Cap premium</span><input id="premiumCapFrac" type="number" step="0.01" value="0.06"></label>
   </div>
   <div class="row2">
     <label title="Quota di abbonati che disdice ogni mese"><span>Churn abb./mese</span><input id="monthlySubChurnFrac" type="number" step="0.01" value="0.07"></label>
     <label title="Quota di acquisti che viene contestata/stornata (chargeback Stripe)"><span>Chargeback</span><input id="chargebackFrac" type="number" step="0.001" value="0.002"></label>
   </div>
   </div>

   <h3>Attività (frazioni 0–1)</h3>
   <div id="vecRates">
   <div class="row2">
     <label title="Quota della base utenti che è attiva in un dato giorno"><span>Attivi/giorno</span><input id="dailyActiveFrac" type="number" step="0.01" value="0.22"></label>
     <label title="Quota di attivi che pubblica un oggetto"><span>Pubblica</span><input id="publishFrac" type="number" step="0.01" value="0.10"></label>
   </div>
   <div class="row2">
     <label title="Quota di attivi che tenta uno sblocco (limitato dall'offerta di oggetti disponibili)"><span>Sblocca</span><input id="claimFrac" type="number" step="0.01" value="0.16"></label>
     <label title="Quota di sblocchi che arriva al ritiro completato (brucia la chiave)"><span>Completa ritiro</span><input id="completeFrac" type="number" step="0.01" value="0.82"></label>
   </div>
   <div class="row2">
     <label title="Quota di sblocchi che viene annullata dal claimer (chiave rimborsata)"><span>Annulla</span><input id="cancelFrac" type="number" step="0.01" value="0.07"></label>
     <label title="Quota di proprietari che non risponde → lo scambio scade dopo 72h (chiave rimborsata)"><span>Owner fantasma</span><input id="ghostOwnerFrac" type="number" step="0.01" value="0.10"></label>
   </div>
   </div>

   <h3>Prezzi (€) & pacchetti</h3>
   <div id="vecPrice">
   <div class="row2">
     <label title="Prezzo di una singola chiave in euro"><span>Chiave base</span><input id="basePriceEUR" type="number" step="0.01" value="0.99"></label>
     <label title="Prezzo dell'abbonamento premium al mese"><span>Premium/mese</span><input id="premiumMonthlyEUR" type="number" step="0.01" value="4.99"></label>
   </div>
   <div class="row2">
     <label title="Commissione Stripe percentuale per transazione"><span>Fee Stripe %</span><input id="stripeFeePct" type="number" step="0.001" value="0.015"></label>
     <label title="Commissione Stripe fissa per transazione (€)"><span>Fee fissa €</span><input id="stripeFeeFixedEUR" type="number" step="0.01" value="0.25"></label>
   </div>
   <div class="row2">
     <label title="Sconto sul pacchetto da 5 chiavi (0.10 = 10%)"><span>Sconto 5x</span><input id="d5" type="number" step="0.01" value="0.10"></label>
     <label title="Sconto sul pacchetto da 10 chiavi"><span>Sconto 10x</span><input id="d10" type="number" step="0.01" value="0.15"></label>
   </div>
   <div class="row2">
     <label title="Sconto sul pacchetto da 20 chiavi"><span>Sconto 20x</span><input id="d20" type="number" step="0.01" value="0.25"></label>
     <label title="Peso (popolarità relativa) del pacchetto da 1 chiave nel mix d'acquisto"><span>Peso 1x</span><input id="w1" type="number" value="50"></label>
   </div>
   <div class="row2">
     <label title="Peso del pacchetto da 5 chiavi"><span>Peso 5x</span><input id="w5" type="number" value="22"></label>
     <label title="Peso del pacchetto da 10 chiavi"><span>Peso 10x</span><input id="w10" type="number" value="20"></label>
   </div>
   <div class="row2">
     <label title="Peso del pacchetto da 20 chiavi"><span>Peso 20x</span><input id="w20" type="number" value="8"></label>
     <label><span></span><span class="muted">pesi = quote del mix</span></label>
   </div>
   </div>

   <div style="margin-top:14px"><button id="runBtn" onclick="runSim()">▶ Lancia simulazione</button></div>
   <p id="msg" class="muted"></p>
  </div>
 </div>

 <div>
  <div class="card" id="liveCard" style="display:none">
   <h2>In corso: <span id="liveName"></span> <span id="livePill" class="pill run">running</span></h2>
   <div class="bar"><i id="liveBar" style="width:0%"></i></div>
   <div class="kpi" id="liveKpi"></div>
   <pre id="liveLog"></pre>
   <div style="margin-top:10px;display:flex;gap:8px">
     <button class="ghost small" onclick="openReport(currentName)">Apri report</button>
     <button class="stop small" onclick="stopSim(currentName)">Ferma</button>
   </div>
  </div>

  <div class="card">
   <h2>Simulazioni</h2>
   <table><thead><tr><th>Nome</th><th>Stato</th><th>Giorno</th><th>Utenti</th><th>Netto €</th><th>Deflaz.</th><th></th></tr></thead>
   <tbody id="runs"><tr><td colspan="7" class="muted">Nessuna ancora.</td></tr></tbody></table>
  </div>
 </div>
</main>
<script>
let currentName=null, poll=null, currentDays=90;
const targetDays={};
const $=(id)=>document.getElementById(id);
const fmt=(n)=>n==null?'–':Number(n).toLocaleString('it-IT');

function onGrowth(){
  const rate = $('growthMode').value==='rate';
  $('growAbs').style.display = rate?'none':'grid';
  $('growRate').style.display = rate?'grid':'none';
}

function onEngine(){
  const vec = $('engine').value==='vectorized';
  ['vecRates','vecRates2','vecRates3','vecPrice'].forEach(id=>{ const el=$(id); if(el) el.style.display = vec?'block':'none'; });
  $('fidScale').style.display = vec?'none':'grid';
  if(vec){ $('initialUsers').value=200000; $('backend').value='embedded'; $('dailyNewUsers').value=9000; }
  else { $('initialUsers').value=300; }
  onGrowth();
}

function collect(){
  const ids=['seed','days','initialUsers','growthMode','dailyNewUsers','dailyGrowthPct','dailyChurnFrac','dailyFrom','dailyTo',
    'basePriceEUR','premiumMonthlyEUR','stripeFeePct','stripeFeeFixedEUR','d5','d10','d20','w1','w5','w10','w20',
    'payerFrac','dailyActiveFrac','publishFrac','claimFrac','proactiveBuyFrac','subscribeFrac','premiumCapFrac',
    'completeFrac','cancelFrac','ghostOwnerFrac','chargebackFrac','monthlySubChurnFrac'];
  const p={}; ids.forEach(i=>{const el=$(i); if(el) p[i]=el.value;});
  if($('name').value.trim()) p.name=$('name').value.trim();
  return p;
}

async function runSim(){
  $('runBtn').disabled=true; $('msg').textContent='Avvio…';
  const r=await fetch('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({engine:$('engine').value, backend:$('backend').value, params:collect()})});
  const d=await r.json(); $('runBtn').disabled=false;
  if(d.error){ $('msg').textContent='Errore: '+d.error; return; }
  $('msg').textContent='Lanciata: '+d.name;
  currentName=d.name; targetDays[d.name]=Number($('days').value)||90; watch(d.name); refreshRuns();
}

function watch(name){
  $('liveCard').style.display='block'; $('liveName').textContent=name;
  if(poll) clearInterval(poll);
  poll=setInterval(()=>tick(name),2500); tick(name);
}

async function tick(name){
  const r=await fetch('/api/status?name='+encodeURIComponent(name)); const d=await r.json();
  const last=(d.daily||[])[d.daily.length-1];
  const days = targetDays[name] || (last? last.simDay+1 : 90);
  $('livePill').className='pill '+(d.running?'run':'done'); $('livePill').textContent=d.running?'running':'finita';
  if(last){
    const pct=Math.min(100,Math.round((last.simDay+1)/days*100));
    $('liveBar').style.width=pct+'%';
    $('liveKpi').innerHTML=[
      ['Giorno',last.simDay+' / '+days],['Utenti',fmt(last.users)],
      ['Netto €',fmt(Math.round(last.revenue.netToDate))],['Abbonati',fmt(last.activeSubscriptions)],
      ['Chiavi b/burn',fmt(last.keys.boughtToDate)+'/'+fmt(last.keys.burnedToDate)],
      ['Deflaz.',last.deflationIndexToDate]
    ].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('');
  }
  $('liveLog').textContent=d.logTail||'';
  if(!d.running){ clearInterval(poll); refreshRuns(); }
}

async function refreshRuns(){
  const r=await fetch('/api/runs'); const rows=await r.json();
  $('runs').innerHTML = rows.length? rows.map(x=>{
    const s=x.summary||{};
    return '<tr><td><b>'+x.name+'</b></td>'+
      '<td><span class="pill '+(x.running?'run':'done')+'">'+(x.running?'running':'finita')+'</span></td>'+
      '<td>'+(x.day??'–')+'</td><td>'+fmt(s.users)+'</td><td>'+fmt(s.netEUR)+'</td><td>'+(s.deflation??'–')+'</td>'+
      '<td><button class="ghost small" onclick="openReport(\\''+x.name+'\\')">report</button> '+
      (x.running?'<button class="stop small" onclick="stopSim(\\''+x.name+'\\')">stop</button>':'')+
      ' <button class="ghost small" onclick="watch(\\''+x.name+'\\')">segui</button></td></tr>';
  }).join('') : '<tr><td colspan="7" class="muted">Nessuna ancora.</td></tr>';
}

function openReport(name){ window.open('/api/report?name='+encodeURIComponent(name),'_blank'); }
async function stopSim(name){ await fetch('/api/stop?name='+encodeURIComponent(name),{method:'POST'}); refreshRuns(); }

onEngine(); refreshRuns(); setInterval(refreshRuns, 5000);
</script>
</body></html>`;
