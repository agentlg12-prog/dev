import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface LeaderboardEntry {
  user_id: string;
  display_name: string | null;
  country: string | null;
  points: number;
}

export function useLeaderboard(country?: string) {
  return useQuery({
    queryKey: ["leaderboard", country || "all"],
    queryFn: async () => {
      let query = supabase
        .from("user_profiles")
        .select("user_id, display_name, country, points")
        .gt("points", 0)
        .order("points", { ascending: false })
        .limit(50);

      if (country && country !== "all") {
        query = query.eq("country", country);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as LeaderboardEntry[];
    },
  });
}

export function useAvailableCountries() {
  return useQuery({
    queryKey: ["leaderboard-countries"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_profiles")
        .select("country")
        .not("country", "is", null)
        .gt("points", 0);

      if (error) throw error;
      const countries = [...new Set((data || []).map((d: any) => d.country).filter(Boolean))] as string[];
      return countries.sort();
    },
  });
}

export function useMyProfile() {
  return useQuery({
    queryKey: ["my-profile"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      const { data, error } = await supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });
}
