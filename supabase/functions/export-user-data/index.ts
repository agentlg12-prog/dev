// GDPR art. 15 (right of access) + art. 20 (data portability): the user can
// download all their personal data in a structured, machine-readable format
// (JSON). Authenticated; uses the service role internally to aggregate across
// the user-data tables (the same set covered by delete_user_data — BUG-29 —
// so the export is symmetric with the deletion).

import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (status: number, obj: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "Content-Type": "application/json", ...extra },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Authenticate the caller via the forwarded JWT.
    const authHeader = req.headers.get("Authorization") || "";
    const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json(401, { error: "unauthorized" });
    const uid = user.id;

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

    // Collect everything in parallel. Each query is scoped to the caller's id
    // (either user_id, claimer_id, sender_id or asker_id depending on the table).
    const [
      profile,
      items,
      myItemLocations,
      claimsAsClaimer,
      claimsOnMyItems,
      sentMessages,
      itemLikes,
      itemWatchers,
      askedQuestions,
      moderationAppeals,
      moderationDecisions,
      messageModerationDecisions,
      notifications,
      pointEvents,
      tokenBurns,
      monthlyWinners,
      subscriptions,
      userTokens,
    ] = await Promise.all([
      admin.from("user_profiles")
        .select("user_id, display_name, points, country, avatar_url, urban_area_id, created_at, updated_at")
        .eq("user_id", uid).maybeSingle(),
      admin.from("items").select("*").eq("user_id", uid),
      // Owner gets the exact coords + full address for their own items.
      admin.from("item_locations").select("*").in("item_id",
        // Subquery via two-step: cheaper than a join here.
        (await admin.from("items").select("id").eq("user_id", uid)).data?.map((r: any) => r.id) ?? []),
      admin.from("claims").select("*").eq("claimer_id", uid),
      admin.from("claims").select("*").in("item_id",
        (await admin.from("items").select("id").eq("user_id", uid)).data?.map((r: any) => r.id) ?? []),
      admin.from("messages").select("*").eq("sender_id", uid),
      admin.from("item_likes").select("*").eq("user_id", uid),
      admin.from("item_watchers").select("*").eq("user_id", uid),
      admin.from("item_questions").select("*").eq("asker_id", uid),
      admin.from("moderation_appeals").select("*").eq("user_id", uid),
      admin.from("moderation_decisions").select("*").eq("user_id", uid),
      admin.from("message_moderation_decisions").select("*").eq("user_id", uid),
      admin.from("notifications").select("*").eq("user_id", uid),
      admin.from("point_events").select("*").eq("user_id", uid),
      admin.from("token_burns").select("*").eq("user_id", uid),
      admin.from("monthly_winners").select("*").eq("user_id", uid),
      admin.from("subscriptions").select("id, user_id, stripe_subscription_id, status, environment, current_period_start, current_period_end, cancel_at_period_end, created_at, updated_at").eq("user_id", uid),
      admin.from("user_tokens").select("user_id, balance, created_at, updated_at").eq("user_id", uid),
    ]);

    const payload = {
      _meta: {
        generated_at: new Date().toISOString(),
        user_id: uid,
        email: user.email ?? null,
        legal_basis: "GDPR art. 15 (right of access) + art. 20 (data portability)",
        notes:
          "This file contains a snapshot of all personal data we hold about you. " +
          "Push device tokens and admin role assignments are not included (internal). " +
          "Stripe payment details (card number, etc.) are held by Stripe — request them directly from your Stripe Customer Portal.",
        site: "https://rekey.city",
      },
      account: {
        id: uid,
        email: user.email ?? null,
        created_at: user.created_at ?? null,
        last_sign_in_at: user.last_sign_in_at ?? null,
        provider: (user.app_metadata as any)?.provider ?? null,
      },
      profile: profile.data ?? null,
      balances: {
        keys: userTokens.data?.[0] ?? null,
      },
      items: items.data ?? [],
      item_locations_owned: myItemLocations.data ?? [],
      claims_made: claimsAsClaimer.data ?? [],
      claims_received: claimsOnMyItems.data ?? [],
      messages_sent: sentMessages.data ?? [],
      item_likes: itemLikes.data ?? [],
      item_watchers: itemWatchers.data ?? [],
      questions_asked: askedQuestions.data ?? [],
      points: pointEvents.data ?? [],
      key_burns: tokenBurns.data ?? [],
      monthly_winners: monthlyWinners.data ?? [],
      subscriptions: subscriptions.data ?? [],
      notifications: notifications.data ?? [],
      moderation_appeals: moderationAppeals.data ?? [],
      moderation_decisions_on_my_content: moderationDecisions.data ?? [],
      message_moderation_decisions: messageModerationDecisions.data ?? [],
    };

    const filename = `rekey-data-export-${uid}-${new Date().toISOString().slice(0, 10)}.json`;
    return json(200, payload, {
      "Content-Disposition": `attachment; filename="${filename}"`,
    });
  } catch (e) {
    console.error("export-user-data failed:", e instanceof Error ? e.message : String(e));
    return json(500, { error: "export_failed" });
  }
});
