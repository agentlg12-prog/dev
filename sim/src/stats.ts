// Daily KPI snapshot + end-of-run aggregates. All reads run as the service role.
import type { Db } from "./db.ts";
import { actAsService } from "./db.ts";

export interface DailySnapshot {
  simDay: number;
  date: string;
  users: number;
  activeSubscriptions: number;
  items: { available: number; in_negotiation: number; claimed: number; pickup_failed: number; total: number };
  claims: { pending: number; completed: number; cancelled: number; expired: number; total: number };
  // money (cumulative-to-date and same-day)
  revenue: { grossToDate: number; netToDate: number; refundsToDate: number; grossToday: number };
  mrr: number;                 // monthly recurring revenue from active subs
  arpu: number;                // net revenue to date / users
  payingUsers: number;
  conversionRate: number;      // paying users / users
  keys: { boughtToDate: number; burnedToDate: number; rewardedToDate: number; outstanding: number };
  deflationIndexToDate: number; // rewarded / burned
  httpSideEffects: number;      // queued emails/push (pg_net calls)
}

const NUM = (v: unknown) => Number(v ?? 0);

export async function snapshot(db: Db, simDay: number, date: Date, premiumMonthlyEUR: number): Promise<DailySnapshot> {
  await actAsService(db);
  const q = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0] as Record<string, unknown>;

  const users = NUM((await q("SELECT count(*) c FROM public.user_profiles")).c);
  const subs = NUM((await q("SELECT count(*) c FROM public.subscriptions WHERE status = 'active'")).c);

  const items = await q(`SELECT
      count(*) FILTER (WHERE status='available') a,
      count(*) FILTER (WHERE status='in_negotiation') n,
      count(*) FILTER (WHERE status='claimed') c,
      count(*) FILTER (WHERE status='pickup_failed') f,
      count(*) t FROM public.items`);

  const claims = await q(`SELECT
      count(*) FILTER (WHERE status='pending') p,
      count(*) FILTER (WHERE status='completed') co,
      count(*) FILTER (WHERE status='cancelled') ca,
      count(*) FILTER (WHERE status='expired') e,
      count(*) t FROM public.claims`);

  const money = await q(`SELECT
      coalesce(sum(gross_eur) FILTER (WHERE kind <> 'refund'),0) gross,
      coalesce(sum(net_eur),0) net,
      coalesce(sum(-net_eur) FILTER (WHERE kind='refund'),0) refunds,
      coalesce(sum(gross_eur) FILTER (WHERE kind <> 'refund' AND at::date = $1::date),0) gross_today
    FROM sim.payments`, [date.toISOString()]);

  const payers = NUM((await q("SELECT count(DISTINCT user_id) c FROM sim.payments WHERE kind <> 'refund'")).c);

  const keysBought = NUM((await q("SELECT coalesce(sum(keys),0) k FROM sim.payments WHERE kind = 'pack'")).k);
  const keysBurned = NUM((await q("SELECT coalesce(sum(amount),0) k FROM public.token_burns")).k);
  const keysRewarded = NUM((await q("SELECT coalesce(sum(tokens_awarded),0) k FROM public.monthly_winners")).k);
  const outstanding = NUM((await q("SELECT coalesce(sum(balance),0) b FROM public.user_tokens")).b);
  const http = NUM((await q("SELECT count(*) c FROM sim.http_log")).c);

  const netToDate = NUM(money.net);
  return {
    simDay,
    date: date.toISOString().slice(0, 10),
    users,
    activeSubscriptions: subs,
    items: { available: NUM(items.a), in_negotiation: NUM(items.n), claimed: NUM(items.c), pickup_failed: NUM(items.f), total: NUM(items.t) },
    claims: { pending: NUM(claims.p), completed: NUM(claims.co), cancelled: NUM(claims.ca), expired: NUM(claims.e), total: NUM(claims.t) },
    revenue: {
      grossToDate: round2(NUM(money.gross)),
      netToDate: round2(netToDate),
      refundsToDate: round2(NUM(money.refunds)),
      grossToday: round2(NUM(money.gross_today)),
    },
    mrr: round2(subs * premiumMonthlyEUR),
    arpu: users ? round2(netToDate / users) : 0,
    payingUsers: payers,
    conversionRate: users ? round4(payers / users) : 0,
    keys: { boughtToDate: keysBought, burnedToDate: keysBurned, rewardedToDate: keysRewarded, outstanding },
    deflationIndexToDate: keysBurned ? round4(keysRewarded / keysBurned) : 0,
    httpSideEffects: http,
  };
}

export async function persistSnapshot(db: Db, snap: DailySnapshot): Promise<void> {
  await actAsService(db);
  await db.query(
    "INSERT INTO sim.daily_stats (sim_day, date, snapshot) VALUES ($1, $2, $3) ON CONFLICT (sim_day) DO UPDATE SET snapshot = EXCLUDED.snapshot",
    [snap.simDay, snap.date, JSON.stringify(snap)]
  );
}

export interface RunSummary {
  days: number;
  finalUsers: number;
  totalGrossEUR: number;
  totalNetEUR: number;
  totalRefundsEUR: number;
  estimatedStripeFeesEUR: number;
  finalMRR: number;
  arpu: number;
  conversionRate: number;
  revenueByKind: Record<string, { count: number; gross: number }>;
  packMix: Record<string, number>;
  keys: { bought: number; burned: number; rewarded: number; outstanding: number };
  deflationIndex: number;
  exchanges: { completed: number; cancelled: number; expired: number; completionRate: number };
  findings: { bySeverity: Record<string, number>; byCode: { code: string; severity: string; count: number; sampleDetail: string }[] };
}

export async function summarize(db: Db, days: number): Promise<RunSummary> {
  await actAsService(db);
  const q = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows;
  const one = async (sql: string, params: unknown[] = []) => (await q(sql, params))[0] as Record<string, unknown>;

  const users = NUM((await one("SELECT count(*) c FROM public.user_profiles")).c);
  const money = await one(`SELECT
      coalesce(sum(gross_eur) FILTER (WHERE kind<>'refund'),0) gross,
      coalesce(sum(net_eur),0) net,
      coalesce(sum(fee_eur) FILTER (WHERE kind<>'refund'),0) fees,
      coalesce(sum(-net_eur) FILTER (WHERE kind='refund'),0) refunds
    FROM sim.payments`);

  const byKindRows = await q("SELECT kind, count(*) n, coalesce(sum(gross_eur),0) g FROM sim.payments GROUP BY kind");
  const revenueByKind: Record<string, { count: number; gross: number }> = {};
  for (const r of byKindRows as Record<string, unknown>[]) revenueByKind[String(r.kind)] = { count: NUM(r.n), gross: round2(NUM(r.g)) };

  const packRows = await q("SELECT pack, count(*) n FROM sim.payments WHERE kind='pack' GROUP BY pack");
  const packMix: Record<string, number> = {};
  for (const r of packRows as Record<string, unknown>[]) packMix[String(r.pack)] = NUM(r.n);

  const subs = NUM((await one("SELECT count(*) c FROM public.subscriptions WHERE status='active'")).c);
  const keysBought = NUM((await one("SELECT coalesce(sum(keys),0) k FROM sim.payments WHERE kind='pack'")).k);
  const keysBurned = NUM((await one("SELECT coalesce(sum(amount),0) k FROM public.token_burns")).k);
  const keysRewarded = NUM((await one("SELECT coalesce(sum(tokens_awarded),0) k FROM public.monthly_winners")).k);
  const outstanding = NUM((await one("SELECT coalesce(sum(balance),0) b FROM public.user_tokens")).b);

  const ex = await one(`SELECT
      count(*) FILTER (WHERE status='completed') c,
      count(*) FILTER (WHERE status='cancelled') ca,
      count(*) FILTER (WHERE status='expired') e FROM public.claims`);
  const completed = NUM(ex.c), cancelled = NUM(ex.ca), expired = NUM(ex.e);
  const payers = NUM((await one("SELECT count(DISTINCT user_id) c FROM sim.payments WHERE kind<>'refund'")).c);

  const sev = await q("SELECT severity, count(*) n FROM sim.findings GROUP BY severity");
  const bySeverity: Record<string, number> = {};
  for (const r of sev as Record<string, unknown>[]) bySeverity[String(r.severity)] = NUM(r.n);
  const codes = await q(`SELECT code, max(severity) severity, count(*) n, max(detail) detail
                         FROM sim.findings GROUP BY code ORDER BY count(*) DESC`);
  const byCode = (codes as Record<string, unknown>[]).map((r) => ({
    code: String(r.code), severity: String(r.severity), count: NUM(r.n), sampleDetail: String(r.detail ?? ""),
  }));

  const netToDate = NUM(money.net);
  return {
    days,
    finalUsers: users,
    totalGrossEUR: round2(NUM(money.gross)),
    totalNetEUR: round2(netToDate),
    totalRefundsEUR: round2(NUM(money.refunds)),
    estimatedStripeFeesEUR: round2(NUM(money.fees)),
    finalMRR: round2(subs * 4.99),
    arpu: users ? round2(netToDate / users) : 0,
    conversionRate: users ? round4(payers / users) : 0,
    revenueByKind,
    packMix,
    keys: { bought: keysBought, burned: keysBurned, rewarded: keysRewarded, outstanding },
    deflationIndex: keysBurned ? round4(keysRewarded / keysBurned) : 0,
    exchanges: {
      completed, cancelled, expired,
      completionRate: completed + cancelled + expired ? round4(completed / (completed + cancelled + expired)) : 0,
    },
    findings: { bySeverity, byCode },
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10000) / 10000;
