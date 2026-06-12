import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SITE_NAME = "RE-KEY";
const SITE_URL = "https://rekey.city";
const FROM = `${SITE_NAME} <noreply@rekey.city>`;

// Only these notification types produce an email (TODO §4: nuova richiesta di
// ritiro, promemoria ritiro, conferma acquisto). The DB trigger filters too;
// this is the server-side source of truth.
const SUBJECTS: Record<string, string> = {
  claim_request: "Nuova richiesta di ritiro",
  pickup_reminder_day1: "Promemoria: rispondi alla richiesta di ritiro",
  pickup_reminder_day2: "Ultimo giorno per rispondere alla richiesta di ritiro",
  keys_purchased: "Acquisto completato",
  moderation_action: "Aggiornamento sulla moderazione di un tuo contenuto",
  premium_renewal_reminder: "Il tuo abbonamento Premium si rinnova a breve",
};

const escapeHtml = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function renderHtml(subject: string, content: string, url: string): string {
  return (
    `<div style="font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;">` +
    `<h2 style="margin:0 0 4px;font-size:20px;color:#111;">${SITE_NAME}</h2>` +
    `<p style="margin:0 0 20px;font-size:13px;color:#777;">${escapeHtml(subject)}</p>` +
    `<p style="font-size:15px;color:#333;line-height:1.5;">${escapeHtml(content)}</p>` +
    `<p style="margin:24px 0;"><a href="${url}" style="background:#111;color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px;font-size:14px;display:inline-block;">Apri ${SITE_NAME}</a></p>` +
    `<p style="font-size:12px;color:#999;margin-top:28px;">Ricevi questa email perché hai un account su <a href="${SITE_URL}" style="color:#999;">rekey.city</a>. Puoi gestire le notifiche dal tuo profilo.</p>` +
    `</div>`
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const { notification_id } = await req.json();
    if (!notification_id) return json({ error: "missing notification_id" }, 400);

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) return json({ error: "RESEND_API_KEY not configured" }, 500);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Proof-of-trigger check (same as send-push-notification): only rows that
    // actually exist in notifications — written by SECURITY DEFINER triggers
    // or the service role — can produce an email. Arbitrary callers can at
    // most replay an existing id, which the dedup below makes a no-op.
    const { data: notif, error: notifErr } = await supabase
      .from("notifications")
      .select("id, user_id, type, content, link")
      .eq("id", notification_id)
      .maybeSingle();
    if (notifErr || !notif) return json({ error: "invalid notification" }, 403);

    const subject = SUBJECTS[notif.type];
    if (!subject) return json({ ok: true, skipped: "type not emailed" });

    // Dedup: one email per notification, ever (replay protection).
    const messageId = `notif-${notif.id}`;
    const { data: alreadySent } = await supabase
      .from("email_send_log")
      .select("id")
      .eq("message_id", messageId)
      .eq("status", "sent")
      .maybeSingle();
    if (alreadySent) return json({ ok: true, skipped: "already sent" });

    const { data: userData, error: userErr } = await supabase.auth.admin.getUserById(
      notif.user_id
    );
    const email = userData?.user?.email;
    if (userErr || !email) return json({ ok: true, skipped: "no email" });

    // Respect unsubscribes / bounces / complaints.
    const { data: suppressed } = await supabase
      .from("suppressed_emails")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (suppressed) {
      await supabase.from("email_send_log").insert({
        message_id: messageId,
        template_name: notif.type,
        recipient_email: email,
        status: "suppressed",
      });
      return json({ ok: true, skipped: "suppressed" });
    }

    // Validate link is an internal app path only (same as send-push-notification).
    const safeLink =
      typeof notif.link === "string" && notif.link.startsWith("/") && !notif.link.startsWith("//")
        ? notif.link
        : "";
    const url = `${SITE_URL}${safeLink}`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
        // Resend dedups by this key too (second safety net behind the log check)
        "Idempotency-Key": messageId,
      },
      body: JSON.stringify({
        from: FROM,
        to: [email],
        subject: `[${SITE_NAME}] ${subject}`,
        html: renderHtml(subject, notif.content, url),
        text: `${notif.content}\n\n${url}`,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      console.error("Resend API error", { status: res.status, body: body.slice(0, 500) });
      await supabase.from("email_send_log").insert({
        message_id: messageId,
        template_name: notif.type,
        recipient_email: email,
        status: "failed",
        error_message: `Resend ${res.status}: ${body.slice(0, 500)}`,
      });
      return json({ error: "send failed" }, 502);
    }

    await supabase.from("email_send_log").insert({
      message_id: messageId,
      template_name: notif.type,
      recipient_email: email,
      status: "sent",
    });

    return json({ ok: true, sent: 1 });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
