import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2/cors";
import { type StripeEnv, createStripeClient } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "No authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Identify the caller from their JWT
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    // BUG-3: cancel any active Stripe subscriptions BEFORE deleting the account,
    // otherwise the user keeps getting billed after deletion.
    try {
      const { data: subs } = await adminClient
        .from("subscriptions")
        .select("stripe_subscription_id, environment, status")
        .eq("user_id", user.id)
        .in("status", ["active", "trialing", "past_due"]);

      for (const s of subs ?? []) {
        if (!s.stripe_subscription_id) continue;
        try {
          const stripe = createStripeClient((s.environment || "sandbox") as StripeEnv);
          await stripe.subscriptions.cancel(s.stripe_subscription_id);
          console.log("Canceled subscription on account deletion:", s.stripe_subscription_id);
        } catch (e) {
          // Don't block account deletion on a Stripe hiccup — log and continue.
          console.error("Failed to cancel subscription", s.stripe_subscription_id, e);
        }
      }
    } catch (e) {
      console.error("Subscription cleanup error (continuing with deletion):", e);
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(user.id);
    if (deleteError) {
      return new Response(JSON.stringify({ error: deleteError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
