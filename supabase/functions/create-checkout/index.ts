import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { type StripeEnv, createStripeClient } from "../_shared/stripe.ts";

// Authoritative server-side mapping of token-pack lookup_keys to token amounts.
// The client-supplied tokenAmount is ignored — only this map is trusted.
const TOKEN_PACK_AMOUNTS: Record<string, number> = {
  token_1: 1,
  token_5: 5,
  token_10: 10,
  token_20: 20,
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Require an authenticated user — only signed-in users can start a checkout.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const authClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const token = authHeader.slice("Bearer ".length).trim();
    const { data: claimsData, error: claimsError } = await authClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims?.sub) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const authUserId = claimsData.claims.sub as string;
    const authEmail = (claimsData.claims.email as string | undefined) ?? null;

    const { priceId, returnUrl, environment, mode } = await req.json();
    if (!priceId || typeof priceId !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(priceId)) {
      return new Response(JSON.stringify({ error: "Invalid priceId" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const env = (environment || 'sandbox') as StripeEnv;
    const stripe = createStripeClient(env);

    const prices = await stripe.prices.list({ lookup_keys: [priceId] });
    if (!prices.data.length) {
      return new Response(JSON.stringify({ error: "Price not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const stripePrice = prices.data[0];
    const isRecurring = mode === 'subscription' || stripePrice.type === 'recurring';

    // Resolve tokenAmount server-side from the validated priceId. Never trust
    // any client-supplied tokenAmount.
    const resolvedTokenAmount = !isRecurring ? TOKEN_PACK_AMOUNTS[priceId] : undefined;
    if (!isRecurring && !resolvedTokenAmount) {
      return new Response(JSON.stringify({ error: "Unknown token pack" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // BUG-4 guard: block starting a second Premium subscription while one is
    // still active (would cause double billing + duplicate Stripe customers).
    if (isRecurring) {
      const { data: existingSub } = await authClient
        .from("subscriptions")
        .select("status, current_period_end")
        .eq("user_id", authUserId)
        .eq("environment", env)
        .in("status", ["active", "trialing"])
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const stillValid =
        existingSub &&
        (!existingSub.current_period_end ||
          new Date(existingSub.current_period_end) > new Date());
      if (stillValid) {
        return new Response(JSON.stringify({ error: "already_subscribed" }), {
          status: 409,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Reuse existing Stripe customer to avoid duplicates on re-subscription.
    const { data: existingSub } = await authClient
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", authUserId)
      .eq("environment", env)
      .not("stripe_customer_id", "is", null)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const existingCustomerId = existingSub?.stripe_customer_id || undefined;

    const session = await stripe.checkout.sessions.create({
      line_items: [{ price: stripePrice.id, quantity: 1 }],
      mode: isRecurring ? "subscription" : "payment",
      ui_mode: "embedded",
      return_url: returnUrl || `${req.headers.get("origin")}/checkout/return?session_id={CHECKOUT_SESSION_ID}`,
      ...(existingCustomerId
        ? { customer: existingCustomerId }
        : authEmail ? { customer_email: authEmail } : {}),
      metadata: {
        userId: authUserId,
        ...(resolvedTokenAmount && { tokenAmount: String(resolvedTokenAmount) }),
      },
      ...(isRecurring && {
        subscription_data: { metadata: { userId: authUserId } },
      }),
      payment_method_types: ['card'],
    });

    return new Response(JSON.stringify({ clientSecret: session.client_secret }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    // Log server-side for observability; don't leak the raw error to the client.
    console.error("create-checkout failed:", error instanceof Error ? error.message : String(error));
    return new Response(JSON.stringify({ error: "checkout_failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
