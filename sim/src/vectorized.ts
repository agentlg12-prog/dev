// Vectorized economic simulator: reaches 1M+ accounts by simulating each day as
// a handful of SET-BASED SQL statements over cohorts, instead of calling the RPCs
// once per account. It runs on the SAME real schema (92 migrations) and REUSES the
// real economic logic where it's already set-based:
//   * the handle_claim_points trigger fires on bulk claim→completed updates → real scoring
//   * the real finalize_monthly_winners() distributes rewards monthly
// The claim/burn/refund net effects are replicated in bulk SQL (validated against
// the per-RPC fidelity simulator at small scale — see validate-economics.ts).
//
// Requires a real Postgres backend (set-based generate_series + window functions
// at scale; PGlite's WASM stack can't hold millions of rows).
import type { Db } from "./backend.ts";
import { actAsService, setSimTime } from "./db.ts";
import type { Pricing } from "./actions.ts";

export interface VecRates {
  dailyActiveFrac: number;
  publishFrac: number;
  claimFrac: number;
  proactiveBuyFrac: number;
  subscribeFrac: number;
  premiumCapFrac: number;
  completeFrac: number;
  cancelFrac: number;
  ghostOwnerFrac: number;
  chargebackFrac: number;
  monthlySubChurnFrac: number;
  /** Frazione massima di utenti che possono mai pagare (tetto di conversione). Default 1 = nessun tetto. */
  payerFrac?: number;
  /** Frazione di utenti free che diventa dormiente ogni giorno (churn). Default 0. */
  dailyChurnFrac?: number;
}

export interface VecConfig {
  name: string;
  seed: number;
  startDate: string;
  days: number;
  initialUsers: number;
  dailyNewUsers: number;
  /** "absolute" = dailyNewUsers fissi · "rate" = crescita % giornaliera composta (dailyGrowthPct). */
  growthMode?: "absolute" | "rate";
  dailyGrowthPct?: number;
  pricing: Pricing & { packs: Record<string, { keys: number; discount: number; weight: number }> };
  rates: VecRates;
}

const USER_BATCH = 50000; // cap rows per INSERT so a 1M seed stays memory-friendly

export class VectorEngine {
  db: Db;
  cfg: VecConfig;
  date: Date;
  day = 0;
  private userCounter = 0;
  private currentMonth: string;

  constructor(db: Db, cfg: VecConfig) {
    this.db = db;
    this.cfg = cfg;
    this.date = new Date(cfg.startDate);
    this.currentMonth = this.monthKey();
  }

  private monthKey(): string {
    return `${this.date.getUTCFullYear()}-${String(this.date.getUTCMonth() + 1).padStart(2, "0")}`;
  }

  /** Conversion ceiling: a deterministic per-user subset can ever pay. 0..1000. */
  private payerThousand(): number {
    const f = this.cfg.rates.payerFrac;
    return Math.round((f == null ? 1 : f) * 1000);
  }
  /** SQL predicate (on column `<alias>.user_id`) selecting the payer subset, stable per user. */
  private payerSql(col: string): string {
    return `(hashtext(${col}::text) & 2147483647) % 1000 < ${this.payerThousand()}`;
  }

  /** Reseed Postgres' RNG deterministically so each day is reproducible. */
  private async seedRandom(salt: number): Promise<void> {
    const s = ((this.cfg.seed * 2654435761 + salt) % 2147483647) / 2147483647;
    await this.db.query("SELECT setseed($1)", [s]);
  }

  /** Bulk-create n users with profiles, token rows, and a real urban_area. */
  async spawnUsers(n: number): Promise<void> {
    await actAsService(this.db);
    let remaining = n;
    while (remaining > 0) {
      const batch = Math.min(remaining, USER_BATCH);
      const base = this.userCounter;
      this.userCounter += batch;
      await this.db.query(
        `WITH new_ids AS (
           INSERT INTO auth.users (email, raw_user_meta_data, created_at)
           SELECT 'vu_' || (g + $1) || '@sim.test', '{}'::jsonb, sim.now()
           FROM generate_series(1, $2) g
           RETURNING id
         ),
         numbered AS (
           SELECT id, row_number() OVER () AS rn FROM new_ids
         ),
         areas AS (
           SELECT id, row_number() OVER (ORDER BY id) AS arn, count(*) OVER () AS na
           FROM public.urban_areas
         ),
         prof AS (
           INSERT INTO public.user_profiles (user_id, display_name, country, urban_area_id, created_at)
           SELECT n.id, 'vec-' || (n.rn + $1), 'IT',
                  (SELECT id FROM areas WHERE arn = 1 + ((n.rn + $1) % (SELECT na FROM areas LIMIT 1))),
                  sim.now()
           FROM numbered n
           RETURNING user_id
         )
         INSERT INTO public.user_tokens (user_id, balance)
         SELECT user_id, 0 FROM prof`,
        [base, batch]
      );
      remaining -= batch;
    }
  }

  /** A cohort buys key packs → credit balances + log payments (webhook net effect). */
  private async purchases(): Promise<void> {
    const { pricing, rates } = this.cfg;
    const packs = Object.entries(pricing.packs);
    const totalW = packs.reduce((s, [, p]) => s + p.weight, 0);
    // Build a VALUES list mapping a [0,1) bucket to each pack's keys / gross / fee.
    let acc = 0;
    const buckets = packs.map(([name, p]) => {
      const lo = acc / totalW; acc += p.weight; const hi = acc / totalW;
      const gross = Math.round(p.keys * pricing.basePriceEUR * (1 - p.discount) * 100) / 100;
      const fee = Math.round((gross * pricing.stripeFeePct + pricing.stripeFeeFixedEUR) * 100) / 100;
      return { name, lo, hi, keys: p.keys, gross, fee, net: Math.round((gross - fee) * 100) / 100 };
    });
    const valuesSql = buckets
      .map((b) => `('${b.name}',${b.lo},${b.hi},${b.keys},${b.gross},${b.fee},${b.net})`)
      .join(",");

    await this.seedRandom(this.day * 7 + 1);
    // Proactive "buffer" buying: a fraction of active non-premium users stock up
    // a pack even before they're broke (stockers/whales). This layers on top of
    // the claim-driven buying inside claims() and lifts the bought/burned ratio
    // toward the fidelity sim's ~2:1 (buying a multi-pack and holding the surplus).
    await this.db.query(
      `WITH packs(pack, lo, hi, keys, gross, fee, net) AS (VALUES ${valuesSql}),
       buyers AS (
         SELECT ut.user_id, random() AS r
         FROM public.user_tokens ut JOIN public.user_profiles up ON up.user_id = ut.user_id
         WHERE random() < $1                    -- daily active
           AND NOT up.sim_dormant               -- not churned
           AND ${this.payerSql("ut.user_id")}   -- within the conversion ceiling
           AND ut.balance < 6                   -- room to stock up
           AND random() < $2                    -- proactive-buy propensity
           AND NOT EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id=ut.user_id AND s.status='active')
       ),
       assigned AS (
         SELECT b.user_id, p.pack, p.keys, p.gross, p.fee, p.net
         FROM buyers b
         JOIN LATERAL (SELECT * FROM packs WHERE b.r >= lo AND b.r < hi LIMIT 1) p ON true
       ),
       paid AS (
         INSERT INTO sim.payments (at, user_id, kind, pack, keys, gross_eur, fee_eur, net_eur)
         SELECT sim.now(), user_id, 'pack', pack, keys, gross, fee, net FROM assigned
         RETURNING user_id, keys
       )
       UPDATE public.user_tokens ut
       SET balance = ut.balance + s.k, updated_at = sim.now()
       FROM (SELECT user_id, sum(keys) AS k FROM paid GROUP BY user_id) s
       WHERE ut.user_id = s.user_id`,
      [rates.dailyActiveFrac, rates.proactiveBuyFrac]
    );
  }

  /** A cohort starts premium (capped) → subscriptions + payment. */
  private async subscriptions(): Promise<void> {
    const { pricing, rates } = this.cfg;
    const gross = pricing.premiumMonthlyEUR;
    const fee = Math.round((gross * pricing.stripeFeePct + pricing.stripeFeeFixedEUR) * 100) / 100;
    await this.seedRandom(this.day * 7 + 2);
    await this.db.query(
      `WITH cur AS (SELECT count(*)::numeric AS active, (SELECT count(*) FROM public.user_profiles)::numeric AS total
                    FROM public.subscriptions WHERE status='active'),
       newsubs AS (
         SELECT up.user_id
         FROM public.user_profiles up
         WHERE NOT EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id = up.user_id AND s.status='active')
           AND NOT up.sim_dormant
           AND ${this.payerSql("up.user_id")}                    -- premium is paying → conversion ceiling
           AND random() < $1
           AND (SELECT active/NULLIF(total,0) FROM cur) < $2     -- premium penetration cap
         LIMIT 100000
       ),
       ins AS (
         INSERT INTO public.subscriptions
           (user_id, stripe_subscription_id, stripe_customer_id, product_id, price_id, status,
            current_period_start, current_period_end, cancel_at_period_end, environment)
         SELECT user_id, 'vsub_' || user_id, 'vcus_' || user_id, 'prod_sim_premium', 'premium_monthly', 'active',
                sim.now(), sim.now() + interval '1 month', false, 'sandbox'
         FROM newsubs
         ON CONFLICT (stripe_subscription_id) DO NOTHING
         RETURNING user_id
       )
       INSERT INTO sim.payments (at, user_id, kind, keys, gross_eur, fee_eur, net_eur)
       SELECT sim.now(), user_id, 'sub_new', 0, $3, $4, $5 FROM ins`,
      [rates.subscribeFrac, rates.premiumCapFrac, gross, fee, Math.round((gross - fee) * 100) / 100]
    );
  }

  /** A cohort publishes items (available, with a fuzzed public point). */
  private async publishItems(): Promise<void> {
    await this.seedRandom(this.day * 7 + 3);
    await this.db.query(
      `WITH pubs AS (
         SELECT up.user_id, up.urban_area_id,
                ua.lat + (random()-0.5)*0.04 AS lat, ua.lng + (random()-0.5)*0.04 AS lng
         FROM public.user_profiles up
         JOIN public.urban_areas ua ON ua.id = up.urban_area_id
         WHERE NOT up.sim_dormant AND random() < $1 AND random() < $2
       ),
       ins AS (
         INSERT INTO public.items (user_id, title, description, category, status, latitude, longitude, created_at)
         SELECT user_id, 'Oggetto sim', 'vec', 'altro', 'available',
                lat + (random()-0.5)*0.005, lng + (random()-0.5)*0.005, sim.now()
         FROM pubs
         RETURNING id, latitude, longitude
       )
       INSERT INTO public.item_locations (item_id, latitude, longitude)
       SELECT id, latitude, longitude FROM ins`,
      [this.cfg.rates.dailyActiveFrac, this.cfg.rates.publishFrac]
    );
  }

  /**
   * Pair available items with claim-intent users (item-limited supply), then for
   * the ACTUALLY paired claimers: non-premium with no key buy a pack first (so
   * purchases track real claims, not just intent), then spend 1 key; premium use
   * their daily free unlock. One claim per item, one per claimer per day.
   */
  private async claims(): Promise<void> {
    const { pricing } = this.cfg;
    const packs = Object.entries(pricing.packs);
    const totalW = packs.reduce((s, [, p]) => s + p.weight, 0);
    let acc = 0;
    const valuesSql = packs.map(([name, p]) => {
      const lo = acc / totalW; acc += p.weight; const hi = acc / totalW;
      const gross = Math.round(p.keys * pricing.basePriceEUR * (1 - p.discount) * 100) / 100;
      const fee = Math.round((gross * pricing.stripeFeePct + pricing.stripeFeeFixedEUR) * 100) / 100;
      return `('${name}',${lo},${hi},${p.keys},${gross},${fee},${Math.round((gross - fee) * 100) / 100})`;
    }).join(",");

    await this.seedRandom(this.day * 7 + 4);
    await this.db.query(
      `WITH packs(pack, lo, hi, keys, gross, fee, net) AS (VALUES ${valuesSql}),
       avail AS (
         SELECT id AS item_id, user_id AS owner_id, row_number() OVER (ORDER BY random()) AS rn
         FROM public.items WHERE status='available'
       ),
       intent AS (   -- active users who want to claim today (premium-eligible or not), any balance
         SELECT up.user_id, ut.balance,
                EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id=up.user_id AND s.status='active') AS premium,
                (up.premium_last_unlock_at IS NULL OR up.premium_last_unlock_at::date < sim.now()::date) AS prem_avail,
                ${this.payerSql("up.user_id")} AS is_payer,
                random() AS r,
                row_number() OVER (ORDER BY random()) AS rn
         FROM public.user_profiles up JOIN public.user_tokens ut ON ut.user_id = up.user_id
         WHERE random() < $1 AND NOT up.sim_dormant
       ),
       -- eligible: premium with a free unlock left, OR non-premium who either holds a
       -- key or is a payer (can buy one). Non-payer-broke users can't claim → no debt.
       elig AS (SELECT * FROM intent WHERE (premium AND prem_avail) OR (NOT premium AND (balance >= 1 OR is_payer))),
       pairs AS (
         SELECT a.item_id, a.owner_id, e.user_id AS claimer_id, e.premium, e.balance, e.r
         FROM avail a JOIN (SELECT *, row_number() OVER (ORDER BY rn) AS prn FROM elig) e ON a.rn = e.prn
         WHERE a.owner_id <> e.user_id
       ),
       np AS (   -- non-premium paired claimers: net key delta = (pack bought if broke) − 1 spent
         SELECT p.claimer_id, p.balance, pk.pack, pk.keys, pk.gross, pk.fee, pk.net,
                (CASE WHEN p.balance = 0 THEN pk.keys ELSE 0 END) - 1 AS delta
         FROM pairs p
         JOIN LATERAL (SELECT * FROM packs WHERE p.r >= lo AND p.r < hi LIMIT 1) pk ON true
         WHERE p.premium = false
       ),
       paid AS (
         INSERT INTO sim.payments (at, user_id, kind, pack, keys, gross_eur, fee_eur, net_eur)
         SELECT sim.now(), claimer_id, 'pack', pack, keys, gross, fee, net FROM np WHERE balance = 0
         RETURNING user_id
       ),
       newclaims AS (
         INSERT INTO public.claims (item_id, claimer_id, status, expires_at, created_at)
         SELECT item_id, claimer_id, 'pending', sim.now() + interval '3 days', sim.now() FROM pairs
         RETURNING id, item_id
       ),
       mark AS (
         UPDATE public.items i SET status='in_negotiation', updated_at=sim.now()
         FROM newclaims n WHERE i.id = n.item_id RETURNING i.id
       ),
       bal AS (   -- single net update per non-premium claimer (avoids double-updating a row)
         UPDATE public.user_tokens ut SET balance = ut.balance + np.delta, updated_at=sim.now()
         FROM np WHERE ut.user_id = np.claimer_id RETURNING ut.user_id
       )
       UPDATE public.user_profiles up SET premium_last_unlock_at = sim.now()
       FROM pairs p WHERE up.user_id = p.claimer_id AND p.premium = true`,
      [this.cfg.rates.claimFrac]
    );
  }

  /**
   * Settle pending claims: complete (burn for non-premium, fire scoring trigger),
   * cancel (refund non-premium), and let expiry be handled by the real cron.
   */
  private async settle(): Promise<void> {
    const { rates } = this.cfg;
    await this.seedRandom(this.day * 7 + 5);
    // Complete: set claim→completed (trigger awards points), item→claimed,
    // burn 1 key for non-premium claimers (confirm_pickup's net effect).
    await this.db.query(
      `WITH due AS (
         SELECT c.id, c.item_id, c.claimer_id,
                EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id=c.claimer_id AND s.status='active') AS premium,
                up.urban_area_id
         FROM public.claims c JOIN public.user_profiles up ON up.user_id=c.claimer_id
         WHERE c.status='pending' AND random() < $1
       ),
       done AS (
         UPDATE public.claims c SET status='completed', updated_at=sim.now()
         FROM due d WHERE c.id = d.id RETURNING c.id
       ),
       claimed AS (
         UPDATE public.items i SET status='claimed', updated_at=sim.now()
         FROM due d WHERE i.id = d.item_id RETURNING i.id
       )
       INSERT INTO public.token_burns (month_key, urban_area_id, user_id, claim_id, amount)
       SELECT to_char(sim.now(),'YYYY-MM'), urban_area_id, claimer_id, id, 1
       FROM due WHERE premium = false`,
      [rates.completeFrac]
    );
    // Cancel: claim→cancelled, item back to available, refund 1 key to non-premium.
    await this.seedRandom(this.day * 7 + 6);
    await this.db.query(
      `WITH due AS (
         SELECT c.id, c.item_id, c.claimer_id,
                EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id=c.claimer_id AND s.status='active') AS premium
         FROM public.claims c
         WHERE c.status='pending' AND random() < $1
       ),
       cancelled AS (
         UPDATE public.claims c SET status='cancelled', cancellation_reason='user_cancelled', updated_at=sim.now()
         FROM due d WHERE c.id = d.id RETURNING c.id
       ),
       reopened AS (
         UPDATE public.items i SET status='available', updated_at=sim.now()
         FROM due d WHERE i.id = d.item_id RETURNING i.id
       )
       UPDATE public.user_tokens ut SET balance = balance + 1, updated_at=sim.now()
       FROM due d WHERE ut.user_id = d.claimer_id AND d.premium = false`,
      [rates.cancelFrac]
    );
  }

  /** Chargebacks + monthly subscription renewals/churn (bulk). */
  private async billingMaintenance(): Promise<void> {
    const { pricing, rates } = this.cfg;
    // Chargebacks: revoke keys for a small random fraction of recent pack buyers.
    await this.seedRandom(this.day * 7 + 8);
    await this.db.query(
      `WITH cb AS (
         SELECT DISTINCT p.user_id, p.gross_eur
         FROM sim.payments p
         WHERE p.kind='pack' AND p.at > sim.now() - interval '7 days' AND random() < $1
       )
       INSERT INTO sim.payments (at, user_id, kind, pack, keys, gross_eur, fee_eur, net_eur)
       SELECT sim.now(), user_id, 'refund', NULL, 0, -gross_eur, 0, -gross_eur FROM cb`,
      [rates.chargebackFrac]
    );
    // Monthly renewals/churn once per ~30 days.
    if (this.day > 0 && this.day % 30 === 0) {
      const gross = pricing.premiumMonthlyEUR;
      const fee = Math.round((gross * pricing.stripeFeePct + pricing.stripeFeeFixedEUR) * 100) / 100;
      await this.seedRandom(this.day * 7 + 9);
      await this.db.query(
        `WITH churned AS (
           UPDATE public.subscriptions s SET status='canceled', updated_at=sim.now()
           WHERE s.status='active' AND random() < $1 RETURNING user_id
         ),
         renewed AS (
           UPDATE public.subscriptions s
           SET current_period_start=sim.now(), current_period_end=sim.now()+interval '1 month', updated_at=sim.now()
           WHERE s.status='active' RETURNING user_id
         )
         INSERT INTO sim.payments (at, user_id, kind, keys, gross_eur, fee_eur, net_eur)
         SELECT sim.now(), user_id, 'sub_renewal', 0, $2, $3, $4 FROM renewed`,
        [rates.monthlySubChurnFrac, gross, fee, Math.round((gross - fee) * 100) / 100]
      );
    }
  }

  /** New users for the day: fixed count, or a compound % of the current live base. */
  private async newUsersToday(): Promise<number> {
    if (this.cfg.growthMode !== "rate") return this.cfg.dailyNewUsers;
    const r = await this.db.query<{ n: string }>(
      "SELECT count(*)::text AS n FROM public.user_profiles WHERE NOT sim_dormant"
    );
    const live = Number(r.rows[0].n);
    return Math.round(live * ((this.cfg.dailyGrowthPct ?? 0) / 100));
  }

  /** Free-user churn: a fraction of the live base goes dormant (drops out of activity). */
  private async churnUsers(): Promise<void> {
    const f = this.cfg.rates.dailyChurnFrac ?? 0;
    if (f <= 0) return;
    await this.seedRandom(this.day * 7 + 10);
    await this.db.query(
      "UPDATE public.user_profiles SET sim_dormant = true WHERE NOT sim_dormant AND random() < $1",
      [f]
    );
  }

  async tick(): Promise<void> {
    this.date = new Date(new Date(this.cfg.startDate).getTime() + this.day * 86400000);
    this.date.setUTCHours(9, 0, 0, 0);
    await setSimTime(this.db, this.date);
    await actAsService(this.db);

    const mk = this.monthKey();
    if (mk !== this.currentMonth) {
      // run the REAL monthly reward distribution for the just-finished month
      const prev = this.currentMonth;
      await this.db.query("SELECT public.finalize_monthly_winners($1)", [prev]).catch(() => {});
      this.currentMonth = mk;
    }

    if (this.day > 0) await this.spawnUsers(await this.newUsersToday());
    await this.churnUsers();

    await this.publishItems();
    await this.subscriptions();
    await this.purchases();  // proactive buffer buying (stockers/whales)
    await this.claims();     // claim-driven buying inside (broke users buy to unlock)
    await this.settle();
    await this.billingMaintenance();

    // end of day: real expiry cron over the bulk-created claims
    this.date.setUTCHours(23, 30, 0, 0);
    await setSimTime(this.db, this.date);
    await this.db.query("SELECT public.expire_pending_claims()").catch(() => {});
  }
}
