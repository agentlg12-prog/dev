// Server-side enforced text writes for chat messages + public Q&A (BUG-5).
// Replaces direct table inserts so content moderation can't be bypassed via the
// REST API. Uses the SAME filters as the client (../_shared/text-filters.ts), so
// behavior is identical. Re-implements the authorization the RLS policies used to
// enforce (since we write with the service role, which bypasses RLS).

import { createClient } from "npm:@supabase/supabase-js@2";
import { detectContactInfo, containsInappropriateContent, detectSpam, type SpamHistoryEntry } from "../_shared/text-filters.ts";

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

    const body = await req.json();
    const surface = body.surface as "message" | "question" | "answer";
    const content = (body.content ?? "").toString();
    if (!content.trim()) return json(400, { error: "empty" });
    if (content.length > 2000) return json(400, { error: "too_long" });

    // Banned users can't post anywhere.
    const { data: prof } = await admin.from("user_profiles").select("banned_at").eq("user_id", uid).maybeSingle();
    if (prof?.banned_at) return json(403, { error: "banned" });

    const logBlock = async (s: string, kind: string, item_id: string | null, claim_id: string | null) => {
      const { data } = await admin.from("message_moderation_decisions").insert({
        user_id: uid, surface: s, filter_kind: kind,
        reason: `${kind} filter (server)`, content_snippet: content.slice(0, 500),
        item_id, claim_id,
      }).select("id").maybeSingle();
      return data?.id ?? null;
    };

    if (surface === "message") {
      const claim_id = (body.claim_id ?? "").toString();
      if (!claim_id) return json(400, { error: "missing_claim" });
      const { data: claim } = await admin.from("claims").select("claimer_id, item_id, status").eq("id", claim_id).maybeSingle();
      if (!claim || claim.status !== "pending") return json(403, { error: "not_allowed" });
      const { data: item } = await admin.from("items").select("user_id").eq("id", claim.item_id).maybeSingle();
      if (claim.claimer_id !== uid && item?.user_id !== uid) return json(403, { error: "not_allowed" });
      // Private chat: only inappropriate content is filtered (contacts are allowed).
      if (containsInappropriateContent(content)) {
        const did = await logBlock("private_chat", "inappropriate", claim.item_id, claim_id);
        return json(200, { blocked: true, kind: "inappropriate", decision_id: did });
      }
      const { error } = await admin.from("messages").insert({
        claim_id, item_id: claim.item_id, sender_id: uid, content: content.trim(),
      });
      if (error) throw error;
      return json(200, { ok: true });
    }

    if (surface === "question") {
      const item_id = (body.item_id ?? "").toString();
      if (!item_id) return json(400, { error: "missing_item" });
      const { data: item } = await admin.from("items").select("id").eq("id", item_id).maybeSingle();
      if (!item) return json(404, { error: "item_not_found" });
      if (detectContactInfo(content)) { const did = await logBlock("public_question", "contact", item_id, null); return json(200, { blocked: true, kind: "contact", decision_id: did }); }
      if (containsInappropriateContent(content)) { const did = await logBlock("public_question", "inappropriate", item_id, null); return json(200, { blocked: true, kind: "inappropriate", decision_id: did }); }
      const { data: hist } = await admin.from("item_questions").select("content, created_at").eq("asker_id", uid).order("created_at", { ascending: false }).limit(50);
      const spam = detectSpam(content, (hist ?? []) as SpamHistoryEntry[]);
      if (spam) { const did = await logBlock("public_question", "spam", item_id, null); return json(200, { blocked: true, kind: "spam", spam, decision_id: did }); }
      const { error } = await admin.from("item_questions").insert({ item_id, asker_id: uid, content: content.trim() });
      if (error) throw error;
      return json(200, { ok: true });
    }

    if (surface === "answer") {
      const question_id = (body.question_id ?? "").toString();
      if (!question_id) return json(400, { error: "missing_question" });
      const { data: q } = await admin.from("item_questions").select("id, item_id, answer").eq("id", question_id).maybeSingle();
      if (!q) return json(404, { error: "question_not_found" });
      const { data: item } = await admin.from("items").select("user_id").eq("id", q.item_id).maybeSingle();
      if (item?.user_id !== uid) return json(403, { error: "not_owner" });
      if (detectContactInfo(content)) { const did = await logBlock("public_answer", "contact", q.item_id, null); return json(200, { blocked: true, kind: "contact", decision_id: did }); }
      if (containsInappropriateContent(content)) { const did = await logBlock("public_answer", "inappropriate", q.item_id, null); return json(200, { blocked: true, kind: "inappropriate", decision_id: did }); }
      // Append to any existing answer (multiple replies), matching the client.
      const merged = q.answer ? `${q.answer}\n${content.trim()}` : content.trim();
      const { error } = await admin.from("item_questions").update({ answer: merged, answered_at: new Date().toISOString() }).eq("id", question_id);
      if (error) throw error;
      return json(200, { ok: true });
    }

    return json(400, { error: "bad_surface" });
  } catch (e) {
    console.error("submit-content error", e);
    return json(500, { error: String(e) });
  }
});
