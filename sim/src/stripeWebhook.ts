// Faithful mirror of the id-extraction logic in
// supabase/functions/payments-webhook/index.ts. Kept in lockstep so the simulator
// exercises the webhook GLUE (BUG-33), not just the SQL RPCs.
//
// The original bug: the webhook read the charge id off `session.payment_intent`
// as if it were an expanded object (`.charges.data[0].id`), but Stripe delivers
// `payment_intent` as a bare `pi_…` string in checkout.session.completed — so the
// id was always null and revocation never matched. The builders below reproduce
// the exact wire shapes Stripe sends (payment_intent as a string; Charge.id = ch_,
// Dispute.id = dp_) and the extractors pull the matching key the same way the real
// handler does. If someone reintroduces the `.charges.data[0].id` mistake, the sim
// credits with a null payment_intent and the chargeback assertion in smoke.ts fails.

// --- extraction (copies of the handler logic) ---------------------------------

export function extractPaymentIntentFromSession(session: any): string | null {
  return typeof session.payment_intent === "string"
    ? session.payment_intent
    : session.payment_intent?.id ?? null;
}

export function extractPaymentIntentFromChargeEvent(obj: any): string | null {
  return typeof obj.payment_intent === "string"
    ? obj.payment_intent
    : obj.payment_intent?.id ?? null;
}

// --- event-object builders (real Stripe delivery shapes) ----------------------

/** checkout.session.completed — payment_intent is a bare string, NOT expanded. */
export function checkoutSessionCompleted(opts: { paymentIntentId: string }) {
  return { object: "checkout.session", payment_intent: opts.paymentIntentId };
}

/** charge.refunded — data.object is a Charge: id = ch_…, exposes payment_intent. */
export function chargeRefunded(opts: { chargeId: string; paymentIntentId: string }) {
  return { object: "charge", id: opts.chargeId, payment_intent: opts.paymentIntentId };
}

/** charge.dispute.* — data.object is a Dispute: id = dp_… (NOT a charge id), exposes payment_intent. */
export function chargeDispute(opts: { disputeId: string; paymentIntentId: string }) {
  return { object: "dispute", id: opts.disputeId, payment_intent: opts.paymentIntentId };
}
