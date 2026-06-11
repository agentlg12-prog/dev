// P1-10 — Notice & Action (DSA art. 16).
// Riceve una segnalazione di contenuto illecito di terzi (annuncio o domanda
// pubblica) da un utente autenticato e la registra in public.content_reports.
// Scrive con il service role (la tabella non ha policy client INSERT) dopo aver:
//  - autenticato il chiamante,
//  - applicato un rate-limit (check_rate_limit),
//  - validato che il target esista e non appartenga al segnalante,
//  - deduplicato sulla unique (reporter_id, target_type, target_id).
// Notifica inoltre gli admin che c'è una nuova segnalazione da esaminare.

import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (status: number, obj: unknown) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });

const REASONS = new Set([
  "illegal_goods", "drugs_weapons", "counterfeit", "hate_violence",
  "sexual_content", "personal_data", "fraud_scam", "other",
]);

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

    // Rate limit: max 5 segnalazioni / 60s per IP (fail-open).
    try {
      const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "0.0.0.0";
      const { data: allowed } = await admin.rpc("check_rate_limit", {
        p_function_name: "report-content",
        p_client_ip: clientIp,
        p_window_seconds: 60,
        p_max_calls: 5,
      });
      if (allowed === false) return json(429, { error: "rate_limit_exceeded" });
    } catch (_) { /* fail-open */ }

    const body = await req.json();
    const targetType = (body.target_type ?? "").toString();
    const targetId = (body.target_id ?? "").toString();
    const reason = (body.reason_category ?? "").toString();
    const description = (body.description ?? "").toString().slice(0, 2000);

    if (targetType !== "item" && targetType !== "question") return json(400, { error: "bad_target_type" });
    if (!targetId) return json(400, { error: "missing_target" });
    if (!REASONS.has(reason)) return json(400, { error: "bad_reason" });

    // Valida che il target esista, risolvi l'item di contesto e blocca i self-report.
    let itemId: string | null = null;
    let ownerId: string | null = null;
    if (targetType === "item") {
      const { data: it } = await admin.from("items").select("id, user_id").eq("id", targetId).maybeSingle();
      if (!it) return json(404, { error: "target_not_found" });
      itemId = it.id;
      ownerId = it.user_id;
    } else {
      const { data: q } = await admin.from("item_questions").select("id, item_id, asker_id").eq("id", targetId).maybeSingle();
      if (!q) return json(404, { error: "target_not_found" });
      itemId = q.item_id;
      ownerId = q.asker_id;
    }
    if (ownerId && ownerId === uid) return json(403, { error: "cannot_report_own" });

    // Insert idempotente: la unique (reporter_id, target_type, target_id) impedisce i doppioni.
    const { data: inserted, error: insErr } = await admin
      .from("content_reports")
      .insert({
        reporter_id: uid,
        target_type: targetType,
        target_id: targetId,
        item_id: itemId,
        reason_category: reason,
        description: description || null,
      })
      .select("id")
      .maybeSingle();

    if (insErr) {
      // 23505 = unique_violation → già segnalato da questo utente.
      if ((insErr as { code?: string }).code === "23505") return json(200, { ok: true, already_reported: true });
      throw insErr;
    }

    // Notifica gli admin (best-effort).
    try {
      const { data: admins } = await admin.from("user_roles").select("user_id").eq("role", "admin");
      if (admins?.length) {
        await admin.from("notifications").insert(
          admins.map((a: { user_id: string }) => ({
            user_id: a.user_id,
            type: "admin_report",
            content: `Nuova segnalazione di contenuto (${reason}) da esaminare.`,
            link: "/admin/reports",
            item_id: itemId,
          })),
        );
      }
    } catch (e) {
      console.warn("admin notify failed", e);
    }

    return json(200, { ok: true, report_id: inserted?.id ?? null });
  } catch (e) {
    console.error("report-content error", e);
    return json(500, { error: String(e) });
  }
});
