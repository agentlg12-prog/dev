// Platform actions, expressed against the REAL production RPCs / write shapes.
// Every user-scoped call impersonates the user via the auth.uid() GUC,
// exactly like PostgREST would with a JWT.
import type { Db } from "./db.ts";
import { actAs, actAsService } from "./db.ts";
import * as W from "./stripeWebhook.ts";

// Business errors the production functions raise on purpose: these are valid
// outcomes, not bugs. Anything else bubbling out of an action IS a finding.
export const EXPECTED_ERRORS = new Set([
  "unauthorized",
  "banned",
  "item_not_found",
  "cannot_claim_own_item",
  "already_claimed_by_user",
  "item_not_available",
  "item_already_claimed",
  "premium_daily_limit_reached",
  "insufficient_tokens",
  "claim_not_found",
]);

export class ActionError extends Error {
  code: string;
  expected: boolean;
  action: string;
  context: Record<string, unknown>;
  constructor(code: string, expected: boolean, action: string, context: Record<string, unknown>) {
    super(`${action}: ${code}`);
    this.code = code;
    this.expected = expected;
    this.action = action;
    this.context = context;
  }
}

function classify(e: unknown, action: string, context: Record<string, unknown>): ActionError {
  const msg = (e as Error).message ?? String(e);
  const code = [...EXPECTED_ERRORS].find((c) => msg.includes(c)) ?? msg;
  return new ActionError(code, EXPECTED_ERRORS.has(code), action, context);
}

let seq = 0;
const nextId = (prefix: string) => `${prefix}_sim_${++seq}`;

export interface SignupInput {
  displayName: string;
  email: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
}

export async function signup(db: Db, input: SignupInput): Promise<{ userId: string; urbanAreaId: string | null }> {
  // Account + initial rows are created by the auth system / signup trigger →
  // service path (these tables block direct authenticated INSERT in production).
  await actAsService(db);
  const u = await db.query<{ id: string }>(
    "INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, $2) RETURNING id",
    [input.email, JSON.stringify({ display_name: input.displayName })]
  );
  const userId = u.rows[0].id;
  await db.query(
    "INSERT INTO public.user_profiles (user_id, display_name, country) VALUES ($1, $2, $3)",
    [userId, input.displayName, input.country]
  );
  await db.query("INSERT INTO public.user_tokens (user_id, balance) VALUES ($1, 0)", [userId]);

  await actAs(db, userId);
  let urbanAreaId: string | null = null;
  try {
    const area = await db.query<{ id: string | null }>(
      "SELECT public.resolve_urban_area($1, $2, $3, $4) AS id",
      [input.city, input.country, input.lat, input.lng]
    );
    urbanAreaId = area.rows[0]?.id ?? null;
    if (urbanAreaId) {
      await db.query("SELECT public.register_user_urban_area($1)", [urbanAreaId]);
    }
  } catch (e) {
    throw classify(e, "signup.urban_area", { userId, city: input.city });
  }
  return { userId, urbanAreaId };
}

export async function publishItem(
  db: Db,
  userId: string,
  input: { title: string; category: string; lat: number; lng: number; address?: string }
): Promise<string> {
  // Mirrors the publish-item edge function: service-role insert (post-moderation)
  // + set_item_location for exact coords / public fuzz.
  await actAsService(db);
  try {
    const r = await db.query<{ id: string }>(
      "INSERT INTO public.items (user_id, title, description, category, status) VALUES ($1, $2, $3, $4, 'available') RETURNING id",
      [userId, input.title, `${input.title} (sim)`, input.category]
    );
    const itemId = r.rows[0].id;
    await db.query("SELECT public.set_item_location($1, $2, $3, $4)", [
      itemId,
      input.lat,
      input.lng,
      input.address ?? null,
    ]);
    return itemId;
  } catch (e) {
    throw classify(e, "publishItem", { userId });
  }
}

export async function claimItem(db: Db, claimerId: string, itemId: string): Promise<string> {
  await actAs(db, claimerId);
  try {
    const r = await db.query<{ claim_id: string }>("SELECT public.claim_item($1, $2) AS claim_id", [itemId, claimerId]);
    return r.rows[0].claim_id;
  } catch (e) {
    throw classify(e, "claimItem", { claimerId, itemId });
  }
}

/**
 * Chat message. Mirrors the submit-content edge function: text moderation
 * (which lives in TypeScript filters, out of scope for this DB-level sim) then a
 * service-role insert. Direct authenticated inserts are blocked by RLS (BUG-5).
 */
export async function sendMessage(db: Db, senderId: string, claimId: string, itemId: string, content: string): Promise<void> {
  await actAsService(db);
  try {
    await db.query(
      "INSERT INTO public.messages (claim_id, item_id, sender_id, content) VALUES ($1, $2, $3, $4)",
      [claimId, itemId, senderId, content]
    );
  } catch (e) {
    throw classify(e, "sendMessage", { senderId, claimId });
  }
}

/** The OWNER reveals the precise pickup address to the active claimer (mirrors the reveal-pickup-address edge function). */
export async function revealPickupAddress(db: Db, ownerId: string, claimId: string, itemId: string): Promise<void> {
  await actAs(db, ownerId);
  try {
    await db.query("SELECT public.get_item_exact_location($1)", [itemId]);
    // the edge function stamps the claim + inserts a system message with the service role
    await db.query("UPDATE public.claims SET pickup_address_revealed_at = sim.now() WHERE id = $1 AND pickup_address_revealed_at IS NULL", [claimId]);
  } catch (e) {
    throw classify(e, "revealPickupAddress", { ownerId, claimId });
  }
}

export async function confirmPickup(db: Db, claimerId: string, claimId: string): Promise<void> {
  await actAs(db, claimerId);
  try {
    await db.query("SELECT public.confirm_pickup($1, $2)", [claimId, claimerId]);
  } catch (e) {
    throw classify(e, "confirmPickup", { claimerId, claimId });
  }
}

export async function cancelClaim(db: Db, userId: string, claimId: string): Promise<void> {
  await actAs(db, userId);
  try {
    await db.query("SELECT public.cancel_claim($1, $2)", [claimId, userId]);
  } catch (e) {
    throw classify(e, "cancelClaim", { userId, claimId });
  }
}

export async function republishItem(db: Db, ownerId: string, itemId: string): Promise<void> {
  await actAs(db, ownerId);
  try {
    await db.query("SELECT public.republish_item($1)", [itemId]);
  } catch (e) {
    throw classify(e, "republishItem", { ownerId, itemId });
  }
}

export interface PackDef {
  keys: number;
  discount: number;
}

export interface Pricing {
  basePriceEUR: number;
  packs: Record<string, PackDef>;
  premiumMonthlyEUR: number;
  stripeFeePct: number;
  stripeFeeFixedEUR: number;
}

export function packGross(pricing: Pricing, pack: string): number {
  const def = pricing.packs[pack];
  return Math.round(def.keys * pricing.basePriceEUR * (1 - def.discount) * 100) / 100;
}

export function stripeFee(pricing: Pricing, gross: number): number {
  return Math.round((gross * pricing.stripeFeePct + pricing.stripeFeeFixedEUR) * 100) / 100;
}

/**
 * Simulated Stripe checkout for a key pack: goes through the exact webhook
 * crediting path (credit_keys_for_stripe_event, service-role) and records the
 * money movement in sim.payments.
 */
export async function purchasePack(
  db: Db,
  userId: string,
  pack: string,
  pricing: Pricing
): Promise<{ eventId: string; chargeId: string; paymentIntentId: string; credited: boolean }> {
  const eventId = nextId("evt");
  const chargeId = nextId("ch");
  const paymentIntentId = nextId("pi");
  const def = pricing.packs[pack];
  await actAs(db, null); // service-role path: webhook, not user JWT
  try {
    // Go through the webhook glue: build the event Stripe actually delivers and
    // extract the payment_intent the same way the handler does (BUG-33 guard) —
    // not by passing a known id straight to the RPC.
    const session = W.checkoutSessionCompleted({ paymentIntentId });
    const piForCredit = W.extractPaymentIntentFromSession(session);
    const r = await db.query<{ credited: boolean }>(
      "SELECT public.credit_keys_for_stripe_event($1, $2, $3, $4, $5) AS credited",
      [eventId, userId, def.keys, null, piForCredit]
    );
    const gross = packGross(pricing, pack);
    const fee = stripeFee(pricing, gross);
    await db.query(
      `INSERT INTO sim.payments (at, user_id, kind, pack, keys, gross_eur, fee_eur, net_eur, stripe_event_id, stripe_charge_id)
       VALUES (sim.now(), $1, 'pack', $2, $3, $4, $5, $6, $7, $8)`,
      [userId, pack, def.keys, gross, fee, Math.round((gross - fee) * 100) / 100, eventId, chargeId]
    );
    return { eventId, chargeId, paymentIntentId, credited: r.rows[0].credited };
  } catch (e) {
    throw classify(e, "purchasePack", { userId, pack });
  }
}

/** Simulated subscription checkout → same upsert the payments-webhook performs. */
export async function subscribe(db: Db, userId: string, pricing: Pricing): Promise<string> {
  const subId = nextId("sub");
  await actAsService(db); // subscriptions upsert is performed by the payments webhook
  try {
    await db.query(
      `INSERT INTO public.subscriptions
         (user_id, stripe_subscription_id, stripe_customer_id, product_id, price_id, status,
          current_period_start, current_period_end, cancel_at_period_end, environment)
       VALUES ($1, $2, $3, 'prod_sim_premium', 'premium_monthly', 'active',
               sim.now(), sim.now() + interval '1 month', false, 'sandbox')
       ON CONFLICT (stripe_subscription_id) DO NOTHING`,
      [userId, subId, nextId("cus")]
    );
    await recordSubPayment(db, userId, "sub_new", pricing);
    return subId;
  } catch (e) {
    throw classify(e, "subscribe", { userId });
  }
}

export async function renewSubscription(db: Db, userId: string, subId: string, pricing: Pricing): Promise<void> {
  await actAsService(db);
  try {
    await db.query(
      `UPDATE public.subscriptions
       SET current_period_start = sim.now(), current_period_end = sim.now() + interval '1 month', updated_at = sim.now()
       WHERE stripe_subscription_id = $1`,
      [subId]
    );
    await recordSubPayment(db, userId, "sub_renewal", pricing);
  } catch (e) {
    throw classify(e, "renewSubscription", { userId, subId });
  }
}

export async function cancelSubscription(db: Db, subId: string): Promise<void> {
  await actAsService(db);
  await db.query(
    "UPDATE public.subscriptions SET status = 'canceled', updated_at = sim.now() WHERE stripe_subscription_id = $1",
    [subId]
  );
}

async function recordSubPayment(db: Db, userId: string, kind: string, pricing: Pricing): Promise<void> {
  const gross = pricing.premiumMonthlyEUR;
  const fee = stripeFee(pricing, gross);
  await db.query(
    `INSERT INTO sim.payments (at, user_id, kind, keys, gross_eur, fee_eur, net_eur)
     VALUES (sim.now(), $1, $2, 0, $3, $4, $5)`,
    [userId, kind, gross, fee, Math.round((gross - fee) * 100) / 100]
  );
}

/**
 * Chargeback via the production revoke path. Builds the Stripe event Stripe
 * actually delivers (a Charge for a refund, a Dispute for a chargeback — whose
 * `.id` is dp_…, NOT a charge id) and extracts the payment_intent the same way
 * the webhook handler does, so this exercises the glue, not just the RPC (BUG-33).
 */
export async function chargeback(
  db: Db,
  userId: string,
  purchase: { chargeId: string; paymentIntentId: string },
  pricing: Pricing,
  pack: string,
  kind: "refund" | "dispute" = "dispute"
): Promise<unknown> {
  await actAs(db, null);
  try {
    const event =
      kind === "refund"
        ? W.chargeRefunded({ chargeId: purchase.chargeId, paymentIntentId: purchase.paymentIntentId })
        : W.chargeDispute({ disputeId: nextId("dp"), paymentIntentId: purchase.paymentIntentId });
    const piForRevoke = W.extractPaymentIntentFromChargeEvent(event);
    const r = await db.query<{ res: unknown }>(
      "SELECT public.revoke_keys_for_charge_event($1, $2) AS res",
      [piForRevoke, nextId("evt")]
    );
    const gross = packGross(pricing, pack);
    await db.query(
      `INSERT INTO sim.payments (at, user_id, kind, pack, keys, gross_eur, fee_eur, net_eur, stripe_charge_id)
       VALUES (sim.now(), $1, 'refund', $2, 0, $3, 0, $4, $5)`,
      [userId, pack, -gross, -gross, purchase.chargeId]
    );
    return r.rows[0].res;
  } catch (e) {
    throw classify(e, "chargeback", { userId, chargeId: purchase.chargeId });
  }
}

export async function recordFinding(
  db: Db,
  f: { simDay: number; severity: string; source: string; code: string; detail: string; context?: Record<string, unknown> }
): Promise<void> {
  await actAsService(db); // sim.* bookkeeping tables are not granted to authenticated
  await db.query(
    `INSERT INTO sim.findings (at, sim_day, severity, source, code, detail, context)
     VALUES (sim.now(), $1, $2, $3, $4, $5, $6)`,
    [f.simDay, f.severity, f.source, f.code, f.detail, JSON.stringify(f.context ?? {})]
  );
}
