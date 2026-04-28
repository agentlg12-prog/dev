// Edge function: moderate item content (text + images) before publishing.
// Uses Lovable AI Gateway (Gemini multimodal) to detect inappropriate or illegal content.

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
  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  if (!apiKey) throw new Error("LOVABLE_API_KEY not configured");
  return await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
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

  try {
    const body = (await req.json()) as ModerationRequest;
    const title = (body.title || "").toString().slice(0, 300);
    const description = (body.description || "").toString().slice(0, 3000);
    const category = (body.category || "").toString().slice(0, 50);
    const images = Array.isArray(body.images) ? body.images.slice(0, 6) : [];

    if (!title.trim() && images.length === 0) {
      return new Response(
        JSON.stringify({ allowed: true } satisfies ModerationResult),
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
      if (typeof img === "string" && img.startsWith("data:image/")) {
        userContent.push({ type: "image_url", image_url: { url: img } });
      }
    }

    const aiBody = {
      model: "google/gemini-2.5-flash",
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
      return new Response(
        JSON.stringify({ error: "rate_limited", message: "Troppe richieste, riprova tra poco." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (aiRes.status === 402) {
      return new Response(
        JSON.stringify({ error: "payment_required", message: "Servizio di moderazione non disponibile. Riprova più tardi." }),
        { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!aiRes.ok) {
      const text = await aiRes.text();
      console.error("AI gateway error", aiRes.status, text);
      // Fail open with a soft warning rather than blocking legitimate posts on infra failure.
      return new Response(
        JSON.stringify({ allowed: true, category: "ok", degraded: true } satisfies ModerationResult & { degraded: true }),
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

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("moderate-item error:", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    // Fail open to avoid blocking users on infra problems.
    return new Response(
      JSON.stringify({ allowed: true, category: "ok", degraded: true, error: message }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});