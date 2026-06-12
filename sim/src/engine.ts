// The simulation engine: grows a synthetic population and runs a daily tick in
// which agents act according to their persona, driving the real platform RPCs.
import type { Db } from "./db.ts";
import { setSimTime, actAs, actAsService } from "./db.ts";
import * as A from "./actions.ts";
import { type Rng, mulberry32, chance, pick, randInt, jitterCoord } from "./rng.ts";
import { type Agent, type PersonaName, PERSONAS, pickPersona } from "./personas.ts";
import { runFrequentJobs, runDailyJobs, runMonthlyJobs } from "./cronrunner.ts";
import { runProbes } from "./probes.ts";

export interface SimConfig {
  name: string;
  seed: number;
  startDate: string;
  days: number;
  initialUsers: number;
  dailyNewUsers: { from: number; to: number };
  pricing: A.Pricing;
  chargebackProb: number;
  monthlySubChurnProb: number;
  personaWeights: Record<string, number>;
  cities: { name: string; country: string; lat: number; lng: number; weight: number }[];
}

const ITEM_TITLES = [
  "Sedia di legno", "Lampada vintage", "Libro di cucina", "Set di piatti", "Bici da città",
  "Tavolino basso", "Cassettiera", "Monitor 24\"", "Tastiera meccanica", "Pianta grassa",
  "Scarpe da running", "Giacca invernale", "Zaino da trekking", "Tappeto", "Specchio",
  "Cornice quadro", "Pentole inox", "Macchina caffè", "Console giochi", "Cuffie",
];
const CATEGORIES = ["arredo", "libri", "elettronica", "abbigliamento", "sport", "casa", "altro"];

interface ItemRef { id: string; ownerId: string; }
interface ClaimRef { id: string; itemId: string; claimerId: string; ownerId: string; day: number; }

export interface EngineState {
  agents: Agent[];
  liveItems: ItemRef[];                // available items, claimable
  openClaims: ClaimRef[];              // pending claims awaiting completion/cancel/expiry
  errorCounts: Record<string, number>; // unexpected error code -> count
}

export class Engine {
  db: Db;
  cfg: SimConfig;
  rng: Rng;
  state: EngineState;
  day = 0;
  date: Date;
  private emailCounter = 0;
  private currentMonth: string;

  constructor(db: Db, cfg: SimConfig) {
    this.db = db;
    this.cfg = cfg;
    this.rng = mulberry32(cfg.seed);
    this.date = new Date(cfg.startDate);
    this.currentMonth = this.monthKey();
    this.state = { agents: [], liveItems: [], openClaims: [], errorCounts: {} };
  }

  private monthKey(): string {
    return `${this.date.getUTCFullYear()}-${String(this.date.getUTCMonth() + 1).padStart(2, "0")}`;
  }

  private cityForNewUser(): { name: string; country: string; lat: number; lng: number } {
    const total = this.cfg.cities.reduce((s, c) => s + c.weight, 0);
    let r = this.rng() * total;
    for (const c of this.cfg.cities) {
      r -= c.weight;
      if (r <= 0) return c;
    }
    return this.cfg.cities[0];
  }

  private async track<T>(fn: () => Promise<T>, opts: { allowExpected?: boolean } = {}): Promise<T | null> {
    try {
      return await fn();
    } catch (e) {
      const err = e as A.ActionError;
      if (err.expected) return null; // legitimate business rejection
      this.state.errorCounts[err.code] = (this.state.errorCounts[err.code] ?? 0) + 1;
      await A.recordFinding(this.db, {
        simDay: this.day,
        severity: "high",
        source: "action",
        code: `unexpected_error:${err.action}`,
        detail: `${err.action} ha sollevato un errore non previsto: ${err.code}`,
        context: err.context,
      });
      return null;
    }
  }

  async spawnUsers(n: number): Promise<void> {
    for (let i = 0; i < n; i++) {
      const city = this.cityForNewUser();
      const j = jitterCoord(this.rng, city.lat, city.lng, 3);
      const personaName: PersonaName = pickPersona(this.rng, this.cfg.personaWeights);
      const persona = PERSONAS[personaName];
      const email = `agent${++this.emailCounter}@sim.test`;
      const displayName = `${personaName}-${this.emailCounter}`;
      const res = await this.track(() =>
        A.signup(this.db, { displayName, email, city: city.name, country: city.country, lat: j.lat, lng: j.lng })
      );
      if (!res) continue;
      this.state.agents.push({
        userId: res.userId, email, displayName, persona,
        city: city.name, country: city.country, lat: j.lat, lng: j.lng,
        urbanAreaId: res.urbanAreaId, alive: true, premiumSubId: null, premiumActive: false,
        keysBoughtTotal: 0, lastPurchase: null, joinedDay: this.day,
      });
    }
  }

  private async keyBalance(userId: string): Promise<number> {
    await actAsService(this.db); // engine bookkeeping reads truth, unfiltered by RLS
    const r = await this.db.query<{ b: number }>("SELECT balance AS b FROM user_tokens WHERE user_id = $1", [userId]);
    return r.rows[0]?.b ?? 0;
  }

  private async agentAct(agent: Agent): Promise<void> {
    const p = agent.persona;
    const rng = this.rng;

    // churn: dormant for good
    if (chance(rng, p.pChurnDay)) {
      agent.alive = false;
      if (agent.premiumSubId && agent.premiumActive) {
        await A.cancelSubscription(this.db, agent.premiumSubId).catch(() => {});
        agent.premiumActive = false;
      }
      return;
    }

    // publish an item
    if (chance(rng, p.pPublish)) {
      const j = jitterCoord(rng, agent.lat, agent.lng, 2);
      const id = await this.track(() =>
        A.publishItem(this.db, agent.userId, {
          title: pick(rng, ITEM_TITLES), category: pick(rng, CATEGORIES), lat: j.lat, lng: j.lng,
          address: `Via ${pick(rng, ITEM_TITLES).split(" ")[0]} ${randInt(rng, 1, 99)}, ${agent.city}`,
        })
      );
      if (id) this.state.liveItems.push({ id, ownerId: agent.userId });
    }

    // subscribe to premium
    if (!agent.premiumActive && chance(rng, p.pSubscribe)) {
      const subId = await this.track(() => A.subscribe(this.db, agent.userId, this.cfg.pricing));
      if (subId) { agent.premiumSubId = subId; agent.premiumActive = true; }
    }

    // browse + claim
    if (chance(rng, p.pBrowseClaim) && this.state.liveItems.length > 0) {
      // pick a claimable item not owned by this agent
      const candidates = this.state.liveItems.filter((it) => it.ownerId !== agent.userId);
      if (candidates.length > 0) {
        const target = pick(rng, candidates);
        // ensure keys unless premium (premium gets 1 free/day)
        if (!agent.premiumActive) {
          const bal = await this.keyBalance(agent.userId);
          if (bal < 1 && chance(rng, p.pBuyPack)) await this.buyPack(agent);
        }
        const claimId = await this.track(() => A.claimItem(this.db, agent.userId, target.id));
        if (claimId) {
          this.state.liveItems = this.state.liveItems.filter((it) => it.id !== target.id);
          this.state.openClaims.push({ id: claimId, itemId: target.id, claimerId: agent.userId, ownerId: target.ownerId, day: this.day });
        }
      }
    }

    // like / ask on random live items
    if (chance(rng, p.pLike) && this.state.liveItems.length > 0) {
      const it = pick(rng, this.state.liveItems);
      if (it.ownerId !== agent.userId) await this.like(agent.userId, it.id);
    }
    if (chance(rng, p.pAsk) && this.state.liveItems.length > 0) {
      const it = pick(rng, this.state.liveItems);
      if (it.ownerId !== agent.userId) await this.ask(agent.userId, it.id);
    }

    // adversarial probes
    if (p.abusive) await runProbes(this, agent);
  }

  private async buyPack(agent: Agent): Promise<void> {
    const res = await this.track(() => A.purchasePack(this.db, agent.userId, agent.persona.preferredPack, this.cfg.pricing));
    if (res) {
      agent.keysBoughtTotal += this.cfg.pricing.packs[agent.persona.preferredPack].keys;
      agent.lastPurchase = { chargeId: res.chargeId, paymentIntentId: res.paymentIntentId, pack: agent.persona.preferredPack };
    }
  }

  private async like(userId: string, itemId: string): Promise<void> {
    await actAs(this.db, userId);
    await this.db.query("INSERT INTO public.item_likes (item_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [itemId, userId]).catch(() => {});
  }

  private async ask(userId: string, itemId: string): Promise<void> {
    // Public Q&A also goes through submit-content (service role) after moderation.
    await actAsService(this.db);
    await this.db.query("INSERT INTO public.item_questions (item_id, asker_id, content) VALUES ($1, $2, $3)", [itemId, userId, "È ancora disponibile?"]).catch(() => {});
  }

  // process open claims: message, reveal, complete, cancel, or ghost
  private async progressClaims(): Promise<void> {
    const still: ClaimRef[] = [];
    for (const c of this.state.openClaims) {
      const claimer = this.state.agents.find((a) => a.userId === c.claimerId);
      const owner = this.state.agents.find((a) => a.userId === c.ownerId);
      if (!claimer || !owner) { still.push(c); continue; }

      // owner ghosts → let it expire (don't touch; expire_pending_claims handles it)
      if (chance(this.rng, owner.persona.pGhostAsOwner)) { still.push(c); continue; }

      // chat
      if (chance(this.rng, claimer.persona.pMessage)) {
        await this.track(() => A.sendMessage(this.db, claimer.userId, c.id, c.itemId, "Ciao, quando posso ritirare?"));
        await this.track(() => A.sendMessage(this.db, owner.userId, c.id, c.itemId, "Quando vuoi!")); // clears expiry
      }

      // claimer cancels
      if (chance(this.rng, claimer.persona.pCancel)) {
        const ok = await this.track(() => A.cancelClaim(this.db, claimer.userId, c.id));
        if (ok !== null) {
          this.state.liveItems.push({ id: c.itemId, ownerId: c.ownerId }); // back to available
          continue;
        }
      }

      // complete pickup
      if (chance(this.rng, claimer.persona.pCompletePickup)) {
        await this.track(() => A.revealPickupAddress(this.db, owner.userId, c.id, c.itemId));
        const ok = await this.track(() => A.confirmPickup(this.db, claimer.userId, c.id));
        if (ok !== null) continue; // done, item consumed
      }

      still.push(c); // remains open
    }
    this.state.openClaims = still;
  }

  // chargebacks on recent purchases (production path, BUG-33 fixed: now revokes)
  private async processChargebacks(): Promise<void> {
    for (const agent of this.state.agents) {
      if (agent.lastPurchase && chance(this.rng, this.cfg.chargebackProb)) {
        await this.track(() => A.chargeback(this.db, agent.userId, agent.lastPurchase!, this.cfg.pricing, agent.lastPurchase!.pack));
        agent.lastPurchase = null;
      }
    }
  }

  // monthly premium renewals + churn
  private async processSubscriptions(): Promise<void> {
    for (const agent of this.state.agents) {
      if (!agent.premiumActive || !agent.premiumSubId) continue;
      // renew or churn — evaluated once per sim month (~30 days)
      if (this.day > 0 && this.day % 30 === 0) {
        if (chance(this.rng, this.cfg.monthlySubChurnProb)) {
          await A.cancelSubscription(this.db, agent.premiumSubId).catch(() => {});
          agent.premiumActive = false;
        } else {
          await this.track(() => A.renewSubscription(this.db, agent.userId, agent.premiumSubId!, this.cfg.pricing));
        }
      }
    }
  }

  async tick(): Promise<void> {
    // advance to 09:00 on the day
    this.date = new Date(new Date(this.cfg.startDate).getTime() + this.day * 86400000);
    this.date.setUTCHours(9, 0, 0, 0);
    await setSimTime(this.db, this.date);

    // month rollover → run monthly jobs against the just-finished month
    const mk = this.monthKey();
    if (mk !== this.currentMonth) {
      await runMonthlyJobs(this.db, this.day);
      this.currentMonth = mk;
    }

    // new arrivals
    if (this.day > 0) {
      await this.spawnUsers(randInt(this.rng, this.cfg.dailyNewUsers.from, this.cfg.dailyNewUsers.to));
    }

    // each live agent acts
    for (const agent of this.state.agents) {
      if (!agent.alive) continue;
      await this.agentAct(agent);
    }

    await this.progressClaims();
    await this.processChargebacks();
    await this.processSubscriptions();

    // advance to end-of-day and run scheduled jobs
    this.date.setUTCHours(23, 30, 0, 0);
    await setSimTime(this.db, this.date);
    await runFrequentJobs(this.db, this.day); // expire_pending_claims, reminders, email queue
    await runDailyJobs(this.db, this.day);    // retention, clustering, etc.
  }
}
