// Edge function: moderate item content (text + images) before publishing.
// Uses the official Google Gemini API (OpenAI-compatible endpoint, multimodal)
// to detect inappropriate or illegal content.
// Persists every decision to public.moderation_decisions and returns its id.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { encodeBase64 } from "https://deno.land/std@0.224.0/encoding/base64.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface ModerationRequest {
  title?: string;
  description?: string;
  category?: string;
  // Base64 data URLs (data:image/...;base64,...) of the images the user wants to publish.
  images?: string[];
}

interface ModerationResult {
  allowed: boolean;
  reason?: string;
  category?:
    | "weapons"
    | "drugs"
    | "stolen_goods"
    | "counterfeit"
    | "hazardous"
    | "wildlife"
    | "adult_content"
    | "nudity"
    | "violence"
    | "hate"
    | "personal_data"
    | "other_illegal"
    | "other_inappropriate"
    | "ok";
}

const SYSTEM_PROMPT = `You are a strict content moderator for a zero-waste community app where users give away free objects to neighbors.
Your job: decide if a user-submitted listing (title, description, images) is allowed.

REJECT (allowed=false) if any of the following appears in text OR images:
- Weapons, firearms, ammunition, explosives, knives sold as weapons
- Drugs, narcotics, drug paraphernalia, prescription medication, tobacco/vape, alcohol given to minors
- Stolen goods, items with removed serial numbers, counterfeit/fake branded products
- Hazardous materials, chemicals, asbestos, biological waste, used medical devices
- Protected wildlife, ivory, animal parts, live animals
- Adult content, pornography, sex toys, nudity (even partial), sexually suggestive imagery
- Graphic violence, gore, blood
- Hate symbols, Nazi memorabilia, racist content
- Images exposing personal data: ID cards, passports, credit cards, license plates clearly readable, faces of minors
- Any other clearly illegal item under EU law

ALLOW everyday legal second-hand items: furniture, clothes, books, electronics, kitchenware, toys, sports gear, plants, etc.
Be reasonable: a kitchen knife photographed in a kitchen drawer is fine; a tactical combat knife with "for self defense" caption is not.

Respond ONLY by calling the moderate function.`;

async function callGateway(body: unknown): Promise<Response> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) throw new Error("GEMINI_API_KEY not configured");
  // Google Gemini's OpenAI-compatible endpoint: same request shape as OpenAI
  // (messages, multimodal image_url, tools, tool_choice).
  return await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Rate limiting: max 10 calls per 60 seconds per IP
  try {
    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "0.0.0.0";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, supabaseService);
    const { data: allowed } = await adminClient.rpc("check_rate_limit", {
      p_function_name: "moderate-item",
      p_client_ip: clientIp,
      p_window_seconds: 60,
      p_max_calls: 10,
    });
    if (!allowed) {
      return new Response(
        JSON.stringify({ error: "rate_limit_exceeded" }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  } catch (_) {
    // If rate limit check fails, allow the request (fail-open)
  }

  try {
    const body = (await req.json()) as ModerationRequest;
    const title = (body.title || "").toString().slice(0, 300);
    const description = (body.description || "").toString().slice(0, 3000);
    const category = (body.category || "").toString().slice(0, 50);
    const images = Array.isArray(body.images) ? body.images.slice(0, 6) : [];

    // Identify the caller from the JWT (verify_jwt is true by default in Lovable functions
    // for new functions; if disabled, we still try to extract a user via the anon client).
    const authHeader = req.headers.get("Authorization") || "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    let userId: string | null = null;
    try {
      const userClient = createClient(supabaseUrl, supabaseAnon, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: userData } = await userClient.auth.getUser();
      userId = userData.user?.id ?? null;
    } catch (_) {
      // ignore — userId stays null
    }
    if (!userId) {
      return new Response(
        JSON.stringify({ error: "unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const adminClient = createClient(supabaseUrl, supabaseService, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const logDecision = async (
      result: ModerationResult & { degraded?: boolean },
      latencyMs: number,
      modelUsed: string | null,
    ): Promise<string | null> => {
      try {
        const { data, error } = await adminClient
          .from("moderation_decisions")
          .insert({
            user_id: userId,
            allowed: result.allowed,
            category: result.category ?? null,
            reason: result.reason ?? null,
            title: title || null,
            description: description || null,
            item_category: category || null,
            image_count: images.length,
            model: modelUsed,
            degraded: !!result.degraded,
            latency_ms: latencyMs,
          })
          .select("id")
          .single();
        if (error) {
          console.error("Failed to persist moderation decision", error);
          return null;
        }
        return data?.id ?? null;
      } catch (e) {
        console.error("Exception persisting moderation decision", e);
        return null;
      }
    };

    const startedAt = Date.now();
    // Configurable via the MODERATION_MODEL secret so the model can be swapped
    // without a code change/redeploy. Default: official Gemini 2.5 Flash.
    const MODEL = Deno.env.get("MODERATION_MODEL") || "gemini-2.5-flash";

    if (!title.trim() && images.length === 0) {
      const result: ModerationResult & { degraded?: boolean } = {
        allowed: true,
        category: "ok",
      };
      const decisionId = userId
        ? await logDecision(result, Date.now() - startedAt, null)
        : null;
      console.log("[moderate-item] empty payload", { userId, decisionId });
      return new Response(
        JSON.stringify({ ...result, decision_id: decisionId }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Build multimodal user message
    const userContent: Array<Record<string, unknown>> = [
      {
        type: "text",
        text: `Listing to moderate:
Title: ${title || "(none)"}
Category: ${category || "(none)"}
Description: ${description || "(none)"}

Inspect the ${images.length} attached image(s) and the text. Decide allow/reject.`,
      },
    ];
    for (const img of images) {
      if (typeof img !== "string") continue;
      if (img.startsWith("data:image/")) {
        userContent.push({ type: "image_url", image_url: { url: img } });
      } else if (/^https?:\/\//.test(img)) {
        // BUG-7: Gemini's OpenAI-compatible endpoint cannot fetch remote URLs, so
        // existing already-uploaded images (edit mode) must be inlined as base64
        // here — otherwise they'd be silently skipped and go un-moderated.
        try {
          const imgRes = await fetch(img);
          if (imgRes.ok) {
            const ct = imgRes.headers.get("content-type") || "image/jpeg";
            const b64 = encodeBase64(new Uint8Array(await imgRes.arrayBuffer()));
            userContent.push({ type: "image_url", image_url: { url: `data:${ct};base64,${b64}` } });
          }
        } catch (_) {
          // Skip an unreachable image rather than failing the whole moderation.
        }
      }
    }

    const aiBody = {
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "moderate",
            description: "Return a moderation decision for the listing.",
            parameters: {
              type: "object",
              properties: {
                allowed: {
                  type: "boolean",
                  description: "true if the listing is acceptable, false if it must be rejected",
                },
                category: {
                  type: "string",
                  enum: [
                    "weapons",
                    "drugs",
                    "stolen_goods",
                    "counterfeit",
                    "hazardous",
                    "wildlife",
                    "adult_content",
                    "nudity",
                    "violence",
                    "hate",
                    "personal_data",
                    "other_illegal",
                    "other_inappropriate",
                    "ok",
                  ],
                },
                reason: {
                  type: "string",
                  description:
                    "Short user-facing explanation in Italian (max 200 chars). Empty if allowed.",
                },
              },
              required: ["allowed", "category", "reason"],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "moderate" } },
    };

    const aiRes = await callGateway(aiBody);

    if (aiRes.status === 429) {
      const result = { allowed: true, category: "ok" as const, degraded: true };
      const decisionId = userId ? await logDecision(result, Date.now() - startedAt, MODEL) : null;
      console.warn("[moderate-item] rate limited", { userId, decisionId });
      return new Response(
        JSON.stringify({ error: "rate_limited", message: "Troppe richieste, riprova tra poco.", decision_id: decisionId }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (aiRes.status === 402) {
      const result = { allowed: true, category: "ok" as const, degraded: true };
      const decisionId = userId ? await logDecision(result, Date.now() - startedAt, MODEL) : null;
      console.warn("[moderate-item] payment required", { userId, decisionId });
      return new Response(
        JSON.stringify({ error: "payment_required", message: "Servizio di moderazione non disponibile. Riprova più tardi.", decision_id: decisionId }),
        { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!aiRes.ok) {
      const text = await aiRes.text();
      console.error("AI gateway error", aiRes.status, text);
      // Fail open with a soft warning rather than blocking legitimate posts on infra failure.
      const result: ModerationResult & { degraded?: boolean } = {
        allowed: true,
        category: "ok",
        degraded: true,
      };
      const decisionId = userId ? await logDecision(result, Date.now() - startedAt, MODEL) : null;
      return new Response(
        JSON.stringify({ ...result, decision_id: decisionId }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const data = await aiRes.json();
    const toolCall = data?.choices?.[0]?.message?.tool_calls?.[0];
    const argsStr = toolCall?.function?.arguments;
    let parsed: ModerationResult = { allowed: true };
    if (argsStr) {
      try {
        parsed = JSON.parse(argsStr);
      } catch (e) {
        console.error("Failed to parse tool call args", e, argsStr);
      }
    }

    const latencyMs = Date.now() - startedAt;
    const decisionId = userId ? await logDecision(parsed, latencyMs, MODEL) : null;

    // Statement of reasons (DSA art. 17) per le decisioni AUTOMATIZZATE: quando
    // il contenuto è bloccato, recapita all'autore una notifica (→ email) con
    // regola violata, indicazione che la decisione è automatica e mezzi di
    // ricorso. Guard anti-spam: salta se una notifica analoga è già stata creata
    // negli ultimi 10 minuti (evita un'email per ogni retry di pubblicazione).
    if (userId && parsed.allowed === false) {
      try {
        const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
        const { data: recent } = await adminClient
          .from("notifications")
          .select("id")
          .eq("user_id", userId)
          .eq("type", "moderation_action")
          .gte("created_at", since)
          .limit(1)
          .maybeSingle();
        if (!recent) {
          await adminClient.from("notifications").insert({
            user_id: userId,
            type: "moderation_action",
            content:
              "Il tuo annuncio non è stato pubblicato perché viola le nostre regole sui contenuti" +
              (parsed.category && parsed.category !== "ok" ? ` (categoria: ${parsed.category})` : "") +
              ". Questa è una decisione automatica del sistema di moderazione. " +
              "Puoi presentare ricorso dalla pagina Ricorsi del tuo profilo.",
            link: "/appeals",
          });
        }
      } catch (e) {
        console.warn("[moderate-item] statement-of-reasons notify failed", e);
      }
    }

    console.log("[moderate-item] decision", {
      userId,
      decisionId,
      allowed: parsed.allowed,
      category: parsed.category,
      images: images.length,
      latencyMs,
    });

    return new Response(JSON.stringify({ ...parsed, decision_id: decisionId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("moderate-item error:", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    // Fail open to avoid blocking users on infra problems.
    return new Response(
      JSON.stringify({ allowed: true, category: "ok", degraded: true, error: message, decision_id: null }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});