import "https://deno.land/x/xhr@0.1.0/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Identify ourselves properly to the upstream geocoders (Nominatim's usage
  // policy requires a valid User-Agent with a contact URL).
  const UA = "RE-KEY/1.0 (+https://re-token.app)";

  try {
    const url = new URL(req.url);
    const lat = url.searchParams.get("lat");
    const lon = url.searchParams.get("lon") || url.searchParams.get("lng");

    // Reverse geocoding (lat/lon -> address). Proxied server-side so the browser
    // never hits Nominatim directly (its usage policy forbids that at volume).
    if (lat && lon) {
      const rLang = (url.searchParams.get("lang") || "en").slice(0, 5);
      const nomUrl =
        `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(lat)}` +
        `&lon=${encodeURIComponent(lon)}&format=json&accept-language=${encodeURIComponent(rLang)}`;
      const rev = await fetch(nomUrl, { headers: { "User-Agent": UA, Accept: "application/json" } });
      if (!rev.ok) {
        return new Response(JSON.stringify({ error: `upstream ${rev.status}` }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const revData = await rev.json();
      return new Response(JSON.stringify(revData), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const q = url.searchParams.get("q")?.trim();
    const langParam = url.searchParams.get("lang") || "en";
    // Photon supports only: default, de, en, fr
    const allowed = new Set(["default", "de", "en", "fr"]);
    const lang = allowed.has(langParam) ? langParam : "en";
    const limit = url.searchParams.get("limit") || "8";

    if (!q || q.length < 2) {
      return new Response(JSON.stringify({ features: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${encodeURIComponent(limit)}&lang=${encodeURIComponent(lang)}`;

    const res = await fetch(photonUrl, {
      headers: {
        "User-Agent": UA,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      return new Response(JSON.stringify({ features: [], error: `upstream ${res.status}` }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await res.json();
    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return new Response(JSON.stringify({ features: [], error: message }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
