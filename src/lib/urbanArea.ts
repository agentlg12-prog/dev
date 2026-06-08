import { supabase } from "@/integrations/supabase/client";

/** Reverse-geocode coords to a municipality via our edge function. */
export async function reverseToCity(
  lat: number,
  lng: number
): Promise<{ city: string; country: string } | null> {
  try {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const res = await fetch(`${supabaseUrl}/functions/v1/geocode-search?lat=${lat}&lon=${lng}&lang=en`);
    const data = await res.json();
    const a = data.address || {};
    const city = a.city || a.town || a.village || a.municipality || a.county || "";
    const country = a.country || "";
    if (!city) return null;
    return { city, country };
  } catch {
    return null;
  }
}

/**
 * Resolve the municipality's urban area for the given coords and register it as
 * the user's area (first-write-wins, no-op if they already have one). Used when a
 * position is recorded outside the leaderboard, e.g. publishing an item with an
 * address. Best-effort: never throws.
 */
export async function registerUrbanAreaFromCoords(lat: number, lng: number): Promise<void> {
  try {
    const geo = await reverseToCity(lat, lng);
    if (!geo) return;
    const { data: areaId } = await supabase.rpc("resolve_urban_area", {
      p_city: geo.city,
      p_country: geo.country,
      p_lat: lat,
      p_lng: lng,
    });
    if (areaId) {
      await supabase.rpc("register_user_urban_area" as any, { p_area_id: areaId as string });
    }
  } catch {
    /* best-effort */
  }
}
