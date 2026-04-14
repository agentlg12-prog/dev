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
        await handleCheckoutCompleted(event.data.object);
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

async function handleCheckoutCompleted(session: any) {
  console.log("Checkout completed:", session.id);

  const userId = session.metadata?.userId;
  const tokenAmount = parseInt(session.metadata?.tokenAmount || "0", 10);

  if (!userId || !tokenAmount) {
    console.error("Missing userId or tokenAmount in metadata", session.metadata);
    return;
  }

  // Add tokens to user balance
  const { data: existing } = await supabase
    .from("user_tokens")
    .select("balance")
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("user_tokens")
      .update({ balance: existing.balance + tokenAmount })
      .eq("user_id", userId);
    if (error) console.error("Error updating token balance:", error);
  } else {
    const { error } = await supabase
      .from("user_tokens")
      .insert({ user_id: userId, balance: tokenAmount });
    if (error) console.error("Error inserting token balance:", error);
  }

  // Send confirmation email
  const customerEmail = session.customer_details?.email || session.customer_email;
  if (customerEmail) {
    console.log(`Purchase confirmation: ${tokenAmount} tokens for ${customerEmail}`);
    // Email notification will be added when email domain is configured
  }

  console.log(`Added ${tokenAmount} tokens to user ${userId}`);
}
