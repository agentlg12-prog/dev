// Server-authoritative item publish/edit with AI moderation (BUG-25).
// Replaces the client's direct items insert/update so moderation can't be
// bypassed. Moderates via moderate-item (which now fetches & inlines image URLs),
// then writes the item with the service role. Direct items INSERT/UPDATE are
// revoked, so this is the only publish path; status changes still go through the
// SECURITY DEFINER RPCs, and item deletion stays a direct owner action.

import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (status: number, obj: unknown) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });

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

    const { data: prof } = await admin.from("user_profiles").select("banned_at").eq("user_id", uid).maybeSingle();
    if (prof?.banned_at) return json(403, { error: "banned" });

    const b = await req.json();
    const editId = b.id ? String(b.id) : null;
    const title = (b.title ?? "").toString().trim();
    if (!title) return json(400, { error: "title_required" });
    const description = (b.description ?? "").toString().trim();
    const category = (b.category ?? "altro").toString();
    const address = (b.address ?? "").toString();           // zone-level (no street)
    const fullAddress = (b.full_address ?? "").toString();  // full street address (private)
    const latitude = Number(b.latitude);
    const longitude = Number(b.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return json(400, { error: "coords_required" });
    const image_urls = Array.isArray(b.image_urls)
      ? b.image_urls.filter((u: unknown) => typeof u === "string").slice(0, 6)
      : [];

    if (editId) {
      const { data: existing } = await admin.from("items").select("user_id").eq("id", editId).maybeSingle();
      if (!existing) return json(404, { error: "item_not_found" });
      if (existing.user_id !== uid) return json(403, { error: "not_owner" });
    }

    // Server-authoritative moderation. Forward the user's identity so moderate-item
    // logs the decision with the right user_id. It fails open on infra error.
    let decisionId: string | null = null;
    try {
      const modRes = await fetch(`${url}/functions/v1/moderate-item`, {
        method: "POST",
        headers: { Authorization: authHeader, apikey: anon, "Content-Type": "application/json" },
        body: JSON.stringify({ title, description, category, images: image_urls }),
      });
      const mod = await modRes.json().catch(() => ({}));
      decisionId = mod?.decision_id ?? null;
      if (mod?.allowed === false) {
        return json(200, { blocked: true, reason: mod.reason ?? null, category: mod.category ?? null, decision_id: decisionId });
      }
    } catch (e) {
      console.warn("moderation call failed, allowing publish", e);
    }

    // BUG-22: items.latitude/longitude store a FUZZED (300-500 m) public point.
    // The exact coords are written to the protected item_locations table by
    // set_item_location (which also computes the fuzz). We never write the exact
    // coords onto the items row.
    const itemData = {
      title: title.slice(0, 200),
      description: description.slice(0, 2000) || null,
      category,
      address: address.slice(0, 500),
      image_url: image_urls[0] ?? null,
      image_urls: image_urls.length ? image_urls : null,
    };

    let itemId: string;
    if (editId) {
      const { error } = await admin.from("items").update(itemData).eq("id", editId);
      if (error) throw error;
      itemId = editId;
    } else {
      const { data: ins, error } = await admin.from("items").insert({ user_id: uid, ...itemData }).select("id").single();
      if (error) throw error;
      itemId = ins.id;
    }

    // Store exact coords + full address (protected) + write fuzzed point onto item.
    const { error: locErr } = await admin.rpc("set_item_location", {
      p_item_id: itemId,
      p_lat: latitude,
      p_lng: longitude,
      p_full_address: fullAddress.slice(0, 500) || null,
    });
    if (locErr) throw locErr;

    if (decisionId) {
      await admin.from("moderation_decisions").update({ item_id: itemId }).eq("id", decisionId).is("item_id", null);
    }

    return json(200, { ok: true, id: itemId });
  } catch (e) {
    console.error("publish-item error", e);
    return json(500, { error: String(e) });
  }
});
