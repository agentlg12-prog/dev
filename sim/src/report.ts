// Emits the run artifacts: JSON (full), CSV (daily timeseries), and a
// self-contained HTML dashboard with inline SVG charts (no dependencies).
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { DailySnapshot, RunSummary } from "./stats.ts";
import type { PolicyOutcome } from "./policylab.ts";

export interface Finding {
  severity: string; source: string; code: string; detail: string; sim_day: number; context: unknown;
}

export interface ReportData {
  config: { name: string; seed: number; days: number };
  summary: RunSummary;
  daily: DailySnapshot[];
  policy: PolicyOutcome[];
  findings: Finding[];
  migrationPatches: { file: string; reason: string; severity: string }[];
}

export function writeReports(outDir: string, data: ReportData): void {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "report.json"), JSON.stringify(data, null, 2));
  writeFileSync(join(outDir, "daily.csv"), toCsv(data.daily));
  writeFileSync(join(outDir, "findings.csv"), findingsCsv(data.findings, data.migrationPatches));
  writeFileSync(join(outDir, "report.html"), toHtml(data));
}

function toCsv(daily: DailySnapshot[]): string {
  const head = [
    "sim_day", "date", "users", "active_subs", "paying_users", "conversion_rate",
    "gross_to_date_eur", "net_to_date_eur", "refunds_to_date_eur", "mrr_eur", "arpu_eur",
    "keys_bought", "keys_burned", "keys_rewarded", "keys_outstanding", "deflation_index",
    "items_total", "claims_completed", "claims_cancelled", "http_side_effects",
  ];
  const rows = daily.map((d) => [
    d.simDay, d.date, d.users, d.activeSubscriptions, d.payingUsers, d.conversionRate,
    d.revenue.grossToDate, d.revenue.netToDate, d.revenue.refundsToDate, d.mrr, d.arpu,
    d.keys.boughtToDate, d.keys.burnedToDate, d.keys.rewardedToDate, d.keys.outstanding, d.deflationIndexToDate,
    d.items.total, d.claims.completed, d.claims.cancelled, d.httpSideEffects,
  ].join(","));
  return [head.join(","), ...rows].join("\n");
}

function findingsCsv(findings: Finding[], patches: { file: string; reason: string; severity: string }[]): string {
  const head = "severity,source,code,sim_day,detail";
  const esc = (s: string) => `"${String(s).replace(/"/g, '""')}"`;
  const rows = findings.map((f) => [f.severity, f.source, f.code, f.sim_day, esc(f.detail)].join(","));
  const patchRows = patches.map((p) => [p.severity, "migration", p.file, 0, esc(p.reason)].join(","));
  return [head, ...patchRows, ...rows].join("\n");
}

// --- minimal inline-SVG line chart ---
function lineChart(series: { label: string; color: string; values: number[] }[], w = 760, h = 220): string {
  const all = series.flatMap((s) => s.values);
  const max = Math.max(1, ...all), min = Math.min(0, ...all);
  const n = Math.max(1, series[0]?.values.length ?? 1);
  const x = (i: number) => 40 + (i / Math.max(1, n - 1)) * (w - 60);
  const y = (v: number) => h - 30 - ((v - min) / (max - min || 1)) * (h - 50);
  const paths = series.map((s) => {
    const d = s.values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2"/>`;
  }).join("");
  const legend = series.map((s, i) =>
    `<g transform="translate(${48 + i * 170},14)"><rect width="12" height="12" fill="${s.color}"/><text x="18" y="11" font-size="12" fill="#374151">${s.label}</text></g>`
  ).join("");
  const yTop = `<text x="6" y="${y(max) + 4}" font-size="10" fill="#9ca3af">${fmt(max)}</text>`;
  const yBot = `<text x="6" y="${y(min) + 4}" font-size="10" fill="#9ca3af">${fmt(min)}</text>`;
  return `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto">
    <rect width="${w}" height="${h}" fill="#fff"/>
    <line x1="40" y1="${h - 30}" x2="${w - 20}" y2="${h - 30}" stroke="#e5e7eb"/>
    ${paths}${legend}${yTop}${yBot}</svg>`;
}

const fmt = (n: number) => Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + "k" : String(Math.round(n * 100) / 100);
const sevColor: Record<string, string> = { critical: "#b91c1c", high: "#ea580c", medium: "#ca8a04", low: "#6b7280", info: "#2563eb" };

function toHtml(data: ReportData): string {
  const d = data.daily;
  const s = data.summary;
  const chartRevenue = lineChart([
    { label: "Ricavo lordo (€)", color: "#2563eb", values: d.map((x) => x.revenue.grossToDate) },
    { label: "Ricavo netto (€)", color: "#16a34a", values: d.map((x) => x.revenue.netToDate) },
  ]);
  const chartUsers = lineChart([
    { label: "Utenti", color: "#7c3aed", values: d.map((x) => x.users) },
    { label: "Abbonati attivi", color: "#db2777", values: d.map((x) => x.activeSubscriptions) },
  ]);
  const chartKeys = lineChart([
    { label: "Chiavi comprate", color: "#0891b2", values: d.map((x) => x.keys.boughtToDate) },
    { label: "Chiavi bruciate", color: "#dc2626", values: d.map((x) => x.keys.burnedToDate) },
    { label: "Chiavi in circolo", color: "#ca8a04", values: d.map((x) => x.keys.outstanding) },
  ]);

  const kpis = [
    ["Ricavo lordo", `€ ${s.totalGrossEUR.toLocaleString("it-IT")}`],
    ["Ricavo netto", `€ ${s.totalNetEUR.toLocaleString("it-IT")}`],
    ["Commissioni Stripe stimate", `€ ${s.estimatedStripeFeesEUR.toLocaleString("it-IT")}`],
    ["Rimborsi/chargeback", `€ ${s.totalRefundsEUR.toLocaleString("it-IT")}`],
    ["MRR finale", `€ ${s.finalMRR.toLocaleString("it-IT")}`],
    ["ARPU", `€ ${s.arpu}`],
    ["Conversione pagante", `${(s.conversionRate * 100).toFixed(1)}%`],
    ["Utenti finali", s.finalUsers.toLocaleString("it-IT")],
    ["Scambi completati", s.exchanges.completed.toLocaleString("it-IT")],
    ["Tasso completamento", `${(s.exchanges.completionRate * 100).toFixed(1)}%`],
    ["Chiavi comprate / bruciate", `${s.keys.bought} / ${s.keys.burned}`],
    ["Indice deflazionario", String(s.deflationIndex)],
  ];

  const findingRows = data.findings.length === 0 && data.migrationPatches.length === 0
    ? `<tr><td colspan="5">Nessun problema rilevato.</td></tr>`
    : [
        ...data.migrationPatches.map((p) =>
          `<tr><td><span style="color:${sevColor[p.severity] ?? "#000"}">${p.severity}</span></td><td>migration</td><td>${p.file}</td><td>—</td><td>${escapeHtml(p.reason)}</td></tr>`),
        ...dedupeFindings(data.findings).map((f) =>
          `<tr><td><span style="color:${sevColor[f.severity] ?? "#000"}">${f.severity}</span></td><td>${f.source}</td><td>${escapeHtml(f.code)} ${f.count > 1 ? `×${f.count}` : ""}</td><td>${f.sim_day}</td><td>${escapeHtml(f.detail)}</td></tr>`),
      ].join("");

  const policyRows = data.policy.map((p) =>
    `<tr><td>${p.params.beta}</td><td>${p.totalBurned}</td><td>${p.totalEmitted}</td>
     <td style="color:${p.deflationIndex < 1 ? "#16a34a" : "#b91c1c"}">${p.deflationIndex}</td>
     <td>${p.areasRewarded}</td><td>${p.winnersCount}</td><td>${p.avgKeysPerWinner}</td></tr>`).join("");

  const packRows = Object.entries(s.packMix).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("");
  const kindRows = Object.entries(s.revenueByKind).map(([k, v]) => `<tr><td>${k}</td><td>${v.count}</td><td>€ ${v.gross}</td></tr>`).join("");

  return `<!doctype html><html lang="it"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>RE-KEY — Simulazione "${data.config.name}"</title>
<style>
 body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#f8fafc;color:#0f172a}
 header{background:#0f172a;color:#fff;padding:20px 28px}
 header h1{margin:0;font-size:20px} header p{margin:4px 0 0;color:#94a3b8;font-size:13px}
 main{max-width:1040px;margin:0 auto;padding:24px}
 .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-bottom:24px}
 .kpi{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:14px}
 .kpi .l{font-size:12px;color:#64748b} .kpi .v{font-size:22px;font-weight:700;margin-top:4px}
 section{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:18px;margin-bottom:22px}
 section h2{margin:0 0 12px;font-size:16px}
 table{width:100%;border-collapse:collapse;font-size:13px}
 th,td{text-align:left;padding:7px 9px;border-bottom:1px solid #eef2f7;vertical-align:top}
 th{color:#475569;font-weight:600;background:#f8fafc}
 .muted{color:#64748b;font-size:12px}
 code{background:#f1f5f9;padding:1px 5px;border-radius:4px}
</style></head><body>
<header><h1>RE-KEY · Report simulazione "${data.config.name}"</h1>
<p>${data.config.days} giorni simulati · seed ${data.config.seed} · ${s.finalUsers.toLocaleString("it-IT")} account sintetici · generato ${new Date().toISOString().slice(0, 16).replace("T", " ")}</p></header>
<main>
 <div class="grid">${kpis.map(([l, v]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div></div>`).join("")}</div>

 <section><h2>Ricavi nel tempo (cumulati)</h2>${chartRevenue}</section>
 <section><h2>Crescita utenti & abbonamenti</h2>${chartUsers}</section>
 <section><h2>Economia delle chiavi</h2>${chartKeys}
   <p class="muted">Indice deflazionario = chiavi emesse come reward / chiavi bruciate. Deve restare &lt; 1.</p></section>

 <section><h2>Calibrazione rilascio chiavi in classifica (policy lab)</h2>
   <p class="muted">Replay della distribuzione <code>Pool = max(floor(β·NetBurned), BaseFloor)</code> sui dati accumulati, senza toccare il DB. Scegli il β massimo che tiene l'indice &lt; 1.</p>
   <table><thead><tr><th>β</th><th>Chiavi bruciate</th><th>Chiavi emesse</th><th>Indice deflaz.</th><th>Aree premiate</th><th>Vincitori</th><th>Media chiavi/vincitore</th></tr></thead><tbody>${policyRows}</tbody></table></section>

 <section><h2>Mix acquisti</h2>
  <div style="display:flex;gap:24px;flex-wrap:wrap">
   <div style="flex:1;min-width:260px"><h3 style="font-size:14px">Per tipo</h3><table><thead><tr><th>Tipo</th><th>N°</th><th>Lordo</th></tr></thead><tbody>${kindRows}</tbody></table></div>
   <div style="flex:1;min-width:260px"><h3 style="font-size:14px">Pacchetti chiavi</h3><table><thead><tr><th>Pacchetto</th><th>N° acquisti</th></tr></thead><tbody>${packRows}</tbody></table></div>
  </div></section>

 <section><h2>Bug & problemi rilevati (${data.findings.length} eventi, ${dedupeFindings(data.findings).length} distinti + ${data.migrationPatches.length} drift migration)</h2>
   <table><thead><tr><th>Severità</th><th>Fonte</th><th>Codice</th><th>Giorno</th><th>Dettaglio</th></tr></thead><tbody>${findingRows}</tbody></table></section>

 <p class="muted">Artifact: <code>report.json</code> (completo) · <code>daily.csv</code> (serie storica) · <code>findings.csv</code>. Le commissioni Stripe sono stimate (${"1,5% + 0,25€"} per transazione).</p>
</main></body></html>`;
}

function dedupeFindings(findings: Finding[]): { severity: string; source: string; code: string; detail: string; sim_day: number; count: number }[] {
  const map = new Map<string, { severity: string; source: string; code: string; detail: string; sim_day: number; count: number }>();
  for (const f of findings) {
    const ex = map.get(f.code);
    if (ex) ex.count++;
    else map.set(f.code, { severity: f.severity, source: f.source, code: f.code, detail: f.detail, sim_day: f.sim_day, count: 1 });
  }
  const order = ["critical", "high", "medium", "low", "info"];
  return [...map.values()].sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity) || b.count - a.count);
}

function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}
