// Owner explicitly reveals the precise pickup address to the active claimer of
// one of their items. Updates item_locations.full_address (if a new address is
// provided), marks the claim as revealed, and inserts a system chat message so
// both sides see the address inline. Service role only — gated on owner auth.

import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (status: number, obj: unknown) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });

// System messages are prefixed so the UI can render them differently. content
// after the prefix is the human-readable address.
const SYSTEM_PREFIX = "[system:pickup_address] ";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization") || "";
    const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json(401, { error: "unauthorized" });
    const uid = user.id;

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

    const b = await req.json();
    const claimId = String(b.claim_id ?? "").trim();
    if (!claimId) return json(400, { error: "claim_id_required" });
    const providedAddress = typeof b.address === "string" ? b.address.trim() : "";

    // Look up the claim + item + owner.
    const { data: claim } = await admin
      .from("claims")
      .select("id, item_id, claimer_id, status, pickup_address_revealed_at, items(user_id)")
      .eq("id", claimId)
      .maybeSingle();
    if (!claim) return json(404, { error: "claim_not_found" });
    if (claim.status !== "pending") return json(409, { error: "claim_not_pending" });

    // Authz: only the item OWNER can reveal.
    const ownerId = (claim as any).items?.user_id;
    if (ownerId !== uid) return json(403, { error: "not_owner" });

    if (claim.pickup_address_revealed_at) {
      // Idempotent — already revealed.
      return json(200, { ok: true, already_revealed: true });
    }

    // Determine the address to publish: either the freshly provided one, or the
    // stored one if the item already had a precise address at publish time.
    let addressToPublish = providedAddress;
    if (!addressToPublish) {
      const { data: loc } = await admin
        .from("item_locations")
        .select("full_address")
        .eq("item_id", claim.item_id)
        .maybeSingle();
      addressToPublish = ((loc?.full_address as string | null) ?? "").trim();
    }
    if (!addressToPublish || addressToPublish.length < 4) {
      return json(400, { error: "address_required" });
    }

    // Reveal in DB (sets full_address if provided + marks claim).
    const { error: rErr } = await admin.rpc("reveal_claim_pickup_address", {
      p_claim_id: claimId,
      p_address: providedAddress ? addressToPublish : null,
    });
    if (rErr) throw rErr;

    // Insert the system chat message so both sides see it inline.
    const { error: mErr } = await admin.from("messages").insert({
      claim_id: claimId,
      item_id: claim.item_id,
      sender_id: uid, // owner is sender
      content: `${SYSTEM_PREFIX}${addressToPublish.slice(0, 500)}`,
    });
    if (mErr) throw mErr;

    return json(200, { ok: true });
  } catch (e) {
    console.error("reveal-pickup-address failed:", e instanceof Error ? e.message : String(e));
    return json(500, { error: "reveal_failed" });
  }
});
