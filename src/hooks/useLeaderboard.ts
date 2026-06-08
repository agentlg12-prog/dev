import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface LeaderboardEntry {
  user_id: string;
  display_name: string | null;
  country: string | null;
  urban_area_id: string | null;
  points: number;
}

export interface UrbanArea {
  id: string;
  name: string;
  country: string;
  is_autonomous: boolean;
}

/**
 * Monthly leaderboard for a given Urban Area (or all if undefined/"all").
 * Points come from `point_events` filtered by current month_key (server-side).
 */
export function useLeaderboard(urbanAreaId?: string) {
  const area = urbanAreaId && urbanAreaId !== "all" ? urbanAreaId : null;
  return useQuery({
    queryKey: ["leaderboard", "monthly", area ?? "all"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_monthly_leaderboard", {
        p_urban_area_id: area,
        p_month_key: null,
        p_limit: 50,
      });
      if (error) throw error;
      return ((data || []) as any[]).map((r) => ({
        user_id: r.user_id,
        display_name: r.display_name,
        country: r.country,
        urban_area_id: r.urban_area_id,
        points: r.points ?? 0,
      })) as LeaderboardEntry[];
    },
  });
}

export function useUrbanAreas() {
  return useQuery({
    queryKey: ["urban-areas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("urban_areas")
        .select("id, name, country, is_autonomous")
        .eq("is_autonomous", true)
        .order("name", { ascending: true });
      if (error) throw error;
      return (data || []) as UrbanArea[];
    },
  });
}

/** Backward-compat shim — no longer used, kept to avoid breaking imports. */
export const useAvailableCountries = useUrbanAreas;

export function useMyProfile() {
  return useQuery({
    queryKey: ["my-profile"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      // NB: do NOT use select("*") — banned_at/banned_by/banned_reason/
      // premium_last_unlock_at had their column SELECT revoked from `authenticated`
      // (privacy hardening), so select("*") returns 42501 and the profile never
      // loads, which silently breaks first-login nickname/avatar auto-generation.
      const { data, error } = await supabase
        .from("user_profiles")
        .select("id, user_id, display_name, points, created_at, updated_at, country, avatar_url, urban_area_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });
}

export function useMyLeaderboardRank(urbanAreaId?: string) {
  const area = urbanAreaId && urbanAreaId !== "all" ? urbanAreaId : null;
  return useQuery({
    queryKey: ["my-leaderboard-rank", "monthly", area ?? "all"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data, error } = await supabase.rpc("get_user_monthly_rank", {
        p_user_id: user.id,
        p_urban_area_id: area,
        p_month_key: null,
      });
      if (error) throw error;
      return (data as number | null) ?? null;
    },
  });
}

/** Current month's points for the logged-in user. */
export function useMyMonthlyPoints() {
  return useQuery({
    queryKey: ["my-monthly-points"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return 0;
      const monthKey = new Date().toISOString().slice(0, 7);
      const { data, error } = await supabase
        .from("point_events")
        .select("points")
        .eq("user_id", user.id)
        .eq("month_key", monthKey)
        .eq("suspicious", false);
      if (error) throw error;
      return (data || []).reduce((s: number, r: any) => s + (r.points || 0), 0);
    },
  });
}
