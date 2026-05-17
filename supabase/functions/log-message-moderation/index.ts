// Logs a client-side message moderation block (chat public/private) and returns a decision_id.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface Body {
  surface: "public_question" | "public_answer" | "private_chat";
  filter_kind: "contact" | "inappropriate" | "spam";
  reason?: string;
  content?: string;
  item_id?: string | null;
  claim_id?: string | null;
}

const ALLOWED_SURFACES = ["public_question", "public_answer", "private_chat"];
const ALLOWED_KINDS = ["contact", "inappropriate", "spam"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = (await req.json()) as Body;
    if (!ALLOWED_SURFACES.includes(body.surface) || !ALLOWED_KINDS.includes(body.filter_kind)) {
      return new Response(JSON.stringify({ error: "invalid_input" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") || "";

    const userClient = createClient(supabaseUrl, anon, { global: { headers: { Authorization: auth } } });
    const { data: u } = await userClient.auth.getUser();
    const userId = u.user?.id;
    if (!userId) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(supabaseUrl, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const snippet = (body.content || "").toString().slice(0, 500);

    const { data, error } = await admin
      .from("message_moderation_decisions")
      .insert({
        user_id: userId,
        surface: body.surface,
        filter_kind: body.filter_kind,
        reason: body.reason ?? null,
        content_snippet: snippet || null,
        item_id: body.item_id ?? null,
        claim_id: body.claim_id ?? null,
      })
      .select("id")
      .single();

    if (error) {
      console.error("log-message-moderation insert error", error);
      return new Response(JSON.stringify({ error: "insert_failed", decision_id: null }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ decision_id: data.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("log-message-moderation error", e);
    return new Response(JSON.stringify({ error: "unknown", decision_id: null }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});