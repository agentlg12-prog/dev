import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// --- FCM v1 helper: build OAuth2 access token from service-account JSON ---
async function getAccessToken(saJson: any): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claim = {
    iss: saJson.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  const enc = (o: any) =>
    btoa(JSON.stringify(o)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const unsigned = `${enc(header)}.${enc(claim)}`;

  const pem = saJson.private_key.replace(/\\n/g, "\n");
  const pemBody = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned)
  );
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const jwt = `${unsigned}.${sigB64}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });
  const json = await res.json();
  if (!json.access_token) throw new Error("FCM token error: " + JSON.stringify(json));
  return json.access_token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { user_id, content, type, notification_id } = await req.json();
    if (!user_id || !content || !notification_id) {
      return new Response(JSON.stringify({ error: "missing fields" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const saRaw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
    if (!saRaw) {
      return new Response(JSON.stringify({ error: "FIREBASE_SERVICE_ACCOUNT_JSON not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const sa = JSON.parse(saRaw);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Authenticate the request by verifying the notification row exists and
    // matches the supplied user_id + content. This prevents arbitrary callers
    // from spoofing push notifications: only notifications actually written
    // to the database (by SECURITY DEFINER triggers / service role) can be
    // dispatched. The `notifications` table cannot be INSERTed by anon or
    // authenticated, so this acts as a proof-of-trigger check.
    const { data: notif, error: notifErr } = await supabase
      .from("notifications")
      .select("id, user_id, content, link")
      .eq("id", notification_id)
      .maybeSingle();
    if (notifErr || !notif || notif.user_id !== user_id || notif.content !== content) {
      return new Response(JSON.stringify({ error: "invalid notification" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Use the DB-verified link (not the caller-supplied one), and still require
    // an internal app path only (no external phishing redirects).
    const safeLink =
      typeof notif.link === "string" && notif.link.startsWith("/") && !notif.link.startsWith("//")
        ? notif.link
        : "";

    const { data: tokens, error } = await supabase
      .from("device_tokens")
      .select("token, platform")
      .eq("user_id", user_id);
    if (error) throw error;
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ ok: true, sent: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const accessToken = await getAccessToken(sa);
    const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

    const title = "RE-KEY";
    const results = await Promise.allSettled(
      tokens.map((t) =>
        fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token: t.token,
              notification: { title, body: content },
              data: { link: safeLink, type: type ?? "" },
              apns: { payload: { aps: { sound: "default" } } },
              android: { priority: "HIGH", notification: { sound: "default" } },
            },
          }),
        }).then(async (r) => ({ status: r.status, body: await r.text(), token: t.token }))
      )
    );

    // Cleanup invalid tokens (404 NOT_FOUND or UNREGISTERED)
    const dead: string[] = [];
    for (const r of results) {
      if (r.status === "fulfilled" && (r.value.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/i.test(r.value.body))) {
        dead.push(r.value.token);
      }
    }
    if (dead.length) {
      await supabase.from("device_tokens").delete().in("token", dead);
    }

    return new Response(JSON.stringify({ ok: true, sent: tokens.length, cleaned: dead.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});