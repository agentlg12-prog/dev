import { createClient } from "npm:@supabase/supabase-js@2";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { type StripeEnv, verifyWebhook } from "../_shared/stripe.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const url = new URL(req.url);
  const env = (url.searchParams.get('env') || 'sandbox') as StripeEnv;

  try {
    const event = await verifyWebhook(req, env);
    console.log("Received event:", event.type, "env:", env);

    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutCompleted(event.id, event.data.object);
        break;
      case "charge.refunded":
      case "charge.dispute.created":
      case "charge.dispute.closed":
        await handleChargeback(event.id, event.type, event.data.object);
        break;
      case "customer.subscription.created":
      case "customer.subscription.updated":
        await handleSubscriptionUpsert(event.data.object, env);
        break;
      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(event.data.object, env);
        break;
      default:
        console.log("Unhandled event:", event.type);
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Webhook error:", e);
    return new Response("Webhook error", { status: 400 });
  }
});

async function handleCheckoutCompleted(eventId: string, session: any) {
  console.log("Checkout completed:", session.id, "event:", eventId);

  const userId = session.metadata?.userId;
  // Read the original "tokenAmount" metadata key for back-compat with sessions
  // created before the rebrand (Stripe sessions in flight still carry it).
  const keyAmount = parseInt(session.metadata?.tokenAmount || "0", 10);

  if (!userId || !keyAmount) {
    // No keys to credit (e.g. a subscription-mode checkout, handled by the
    // customer.subscription.* events). Not an error.
    console.log("No key credit for this checkout (no userId/tokenAmount)", session.metadata);
    return;
  }

  // Idempotent credit: dedups by Stripe event id and credits in one transaction.
  // Throws on DB error → outer handler returns non-2xx → Stripe retries safely.
  //
  // In checkout.session.completed the webhook body is parsed raw (no `expand`),
  // so session.payment_intent is a string id (pi_…), not an expanded object —
  // capture it as the stable key the refund/chargeback path matches on (BUG-33).
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;
  const { data: credited, error: rpcError } = await supabase.rpc("credit_keys_for_stripe_event", {
    p_event_id: eventId,
    p_user_id: userId,
    p_amount: keyAmount,
    p_charge_id: null,
    p_payment_intent: paymentIntentId,
  });
  if (rpcError) {
    throw new Error(`Failed to credit keys for event ${eventId}: ${rpcError.message}`);
  }
  if (credited === false) {
    console.log(`Duplicate event ${eventId} — keys already credited, skipping`);
    return;
  }
  console.log(`Added ${keyAmount} keys to user ${userId} (event ${eventId})`);

  // Purchase confirmation: in-app notification → the DB triggers fan it out
  // to push (trg_dispatch_push) and email (trg_dispatch_email). Failure here
  // must not make Stripe retry the event (keys are already credited).
  const { error: notifError } = await supabase.from("notifications").insert({
    user_id: userId,
    type: "keys_purchased",
    content:
      keyAmount === 1
        ? "Acquisto completato: 1 Key aggiunta al tuo account."
        : `Acquisto completato: ${keyAmount} Key aggiunte al tuo account.`,
    link: "/profile",
  });
  if (notifError) {
    console.error(`Failed to insert keys_purchased notification for ${userId}:`, notifError.message);
  }
}

async function handleSubscriptionUpsert(subscription: any, env: StripeEnv) {
  const userId = subscription.metadata?.userId;
  if (!userId) {
    console.error("No userId in subscription metadata");
    return;
  }
  const item = subscription.items?.data?.[0];
  const priceId = item?.price?.id;
  const productId = item?.price?.product;
  // Stripe moved current_period_* from the subscription to the subscription item
  // in recent API versions — read item-level as a fallback so the period is never
  // wrongly null (which would make Premium appear active forever).
  const periodStart = subscription.current_period_start ?? item?.current_period_start;
  const periodEnd = subscription.current_period_end ?? item?.current_period_end;

  const { error } = await supabase.from("subscriptions").upsert(
    {
      user_id: userId,
      stripe_subscription_id: subscription.id,
      stripe_customer_id: subscription.customer,
      product_id: productId,
      price_id: priceId,
      status: subscription.status,
      current_period_start: periodStart ? new Date(periodStart * 1000).toISOString() : null,
      current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      cancel_at_period_end: subscription.cancel_at_period_end || false,
      environment: env,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "stripe_subscription_id" }
  );
  if (error) throw new Error(`Subscription upsert failed for ${subscription.id}: ${error.message}`);
  console.log(`Subscription ${subscription.id} upserted for user ${userId}, status=${subscription.status}`);
}

async function handleSubscriptionDeleted(subscription: any, env: StripeEnv) {
  const { error } = await supabase
    .from("subscriptions")
    .update({ status: "canceled", updated_at: new Date().toISOString() })
    .eq("stripe_subscription_id", subscription.id)
    .eq("environment", env);
  if (error) throw new Error(`Subscription delete failed for ${subscription.id}: ${error.message}`);
}

async function handleChargeback(eventId: string, eventType: string, obj: any) {
  // obj is a Charge (charge.refunded) or a Dispute (charge.dispute.*). Match on
  // payment_intent (pi_…), which both expose and which we stored at credit time —
  // obj.id differs by type (ch_… vs dp_…) and would never match (BUG-33).
  const paymentIntentId =
    typeof obj.payment_intent === "string"
      ? obj.payment_intent
      : obj.payment_intent?.id ?? null;
  console.log("Chargeback/refund event:", eventType, "payment_intent:", paymentIntentId);

  if (!paymentIntentId) {
    console.error(`No payment_intent on ${eventType} event ${eventId}; cannot revoke keys`);
    return;
  }

  const { data: result, error: rpcError } = await supabase.rpc("revoke_keys_for_charge_event", {
    p_payment_intent: paymentIntentId,
    p_stripe_event_id: eventId,
  });

  if (rpcError) {
    throw new Error(`Failed to revoke keys for payment_intent ${paymentIntentId}: ${rpcError.message}`);
  }
  console.log("Chargeback handled:", result);
}
