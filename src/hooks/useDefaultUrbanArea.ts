import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useMyProfile } from "@/hooks/useLeaderboard";
import { geolocationAllowed, requestConsent, subscribe } from "@/lib/consent";
import { useAuth } from "@/contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";

const STORAGE_KEY = "rekey.leaderboard.urbanAreaId";

export type UrbanAreaSource = "geo" | "storage" | "profile" | "fallback" | "manual";

async function reverseGeocode(lat: number, lng: number): Promise<{ city: string; country: string } | null> {
  try {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const res = await fetch(
      `${supabaseUrl}/functions/v1/geocode-search?lat=${lat}&lon=${lng}&lang=en`
    );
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

async function resolveFromGeo(): Promise<string | null> {
  // ePrivacy: no device location without prior consent.
  if (!geolocationAllowed()) return null;
  if (!("geolocation" in navigator)) return null;
  const pos = await new Promise<GeolocationPosition | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve(p),
      () => resolve(null),
      { timeout: 4000, maximumAge: 30 * 60 * 1000 }
    );
  });
  if (!pos) return null;
  const geo = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
  if (!geo) return null;
  const { data, error } = await supabase.rpc("resolve_urban_area", {
    p_city: geo.city,
    p_country: geo.country,
    p_lat: pos.coords.latitude,
    p_lng: pos.coords.longitude,
  });
  if (error) return null;
  return (data as string | null) ?? null;
}

export function useDefaultUrbanArea() {
  const { data: myProfile } = useMyProfile() as { data: any };
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [urbanAreaId, setUrbanAreaIdState] = useState<string>("all");
  const [source, setSource] = useState<UrbanAreaSource>("fallback");
  const [resolving, setResolving] = useState(true);

  const persist = useCallback((id: string) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  // Register the resolved area onto the user's profile so they appear in that
  // area's leaderboard. First-write-wins (the RPC keeps an already-set area), so
  // this records the FIRST place a position was registered for the user; later
  // browsing other areas in the leaderboard doesn't change it. "all" isn't real.
  const persistToProfile = useCallback(
    async (id: string) => {
      if (!user || !id || id === "all") return;
      try {
        await supabase.rpc("register_user_urban_area" as any, { p_area_id: id });
        queryClient.invalidateQueries({ queryKey: ["my-profile"] });
        queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
        queryClient.invalidateQueries({ queryKey: ["my-leaderboard-rank"] });
      } catch {
        /* best-effort */
      }
    },
    [user, queryClient]
  );

  const setUrbanAreaId = useCallback(
    (id: string, src: UrbanAreaSource = "manual") => {
      setUrbanAreaIdState(id);
      setSource(src);
      persist(id);
      void persistToProfile(id);
    },
    [persist, persistToProfile]
  );

  const refreshFromGeo = useCallback(async () => {
    // Explicit "use my location": if geo consent hasn't been granted yet, open
    // the consent banner instead of silently doing nothing. The user grants it
    // and taps again (or the effect below re-resolves once consent flips on).
    if (!geolocationAllowed()) {
      requestConsent("geolocation");
      return null;
    }
    setResolving(true);
    const id = await resolveFromGeo();
    if (id) {
      setUrbanAreaIdState(id);
      setSource("geo");
      persist(id);
      void persistToProfile(id);
    }
    setResolving(false);
    return id;
  }, [persist, persistToProfile]);

  // If the user grants geolocation consent (e.g. via the banner opened by
  // refreshFromGeo) while still on "all", resolve their area immediately.
  useEffect(() => {
    const unsub = subscribe((state) => {
      if (state.geolocation && urbanAreaId === "all") {
        void refreshFromGeo();
      }
    });
    return unsub;
  }, [urbanAreaId, refreshFromGeo]);

  // Initial resolution: geo → storage → profile → fallback
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // 1) Try cached first to show instantly
      let cached: string | null = null;
      try {
        cached = window.localStorage.getItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
      if (cached && !cancelled) {
        setUrbanAreaIdState(cached);
        setSource(cached === "all" ? "fallback" : "storage");
      } else if (myProfile?.urban_area_id && !cancelled) {
        // No cache yet — show profile UA immediately as best-effort default
        setUrbanAreaIdState(myProfile.urban_area_id);
        setSource("profile");
      }

      // If we already have a valid cached/profile UA, skip slow geo lookup.
      if ((cached && cached !== "all") || myProfile?.urban_area_id) {
        setResolving(false);
        return;
      }

      // 2) Try geo in background (only when no cache/profile available)
      const geoId = await resolveFromGeo();
      if (cancelled) return;
      if (geoId) {
        setUrbanAreaIdState(geoId);
        setSource("geo");
        persist(geoId);
        void persistToProfile(geoId);
        setResolving(false);
        return;
      }

      // 3) If still no cache, try profile
      if (!cached && myProfile?.urban_area_id) {
        setUrbanAreaIdState(myProfile.urban_area_id);
        setSource("profile");
        persist(myProfile.urban_area_id);
      }
      setResolving(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myProfile?.urban_area_id]);

  return { urbanAreaId, setUrbanAreaId, source, resolving, refreshFromGeo };
}