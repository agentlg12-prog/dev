import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface PublicProfileData {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  country: string | null;
  points: number;
}

export interface SideRating {
  completed: number;
  failed: number;
  /** 0..5 stars, derived from completion ratio. */
  rating: number;
  sampleSize: number;
  /** True when there's not enough history to compute a meaningful rating. */
  isNew: boolean;
}

export interface ReliabilityStats {
  asPublisher: SideRating;
  asClaimer: SideRating;
  publishedCount: number;
}

const MIN_SAMPLE = 2;

function toRating(completed: number, failed: number): SideRating {
  const sampleSize = completed + failed;
  if (sampleSize < MIN_SAMPLE) {
    return { completed, failed, rating: 0, sampleSize, isNew: true };
  }
  const ratio = completed / sampleSize;
  // Map 0..1 ratio to 2..5 stars so a single failure isn't catastrophic.
  const rating = Math.round((2 + ratio * 3) * 10) / 10;
  return { completed, failed, rating, sampleSize, isNew: false };
}

export function usePublicProfile(userId: string | undefined | null) {
  return useQuery({
    queryKey: ["public-profile", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_profiles")
        .select("user_id, display_name, avatar_url, country, points")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return data as PublicProfileData | null;
    },
  });
}

export function usePublicUserItems(userId: string | undefined | null) {
  return useQuery({
    queryKey: ["public-user-items", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("items")
        .select("*")
        .eq("user_id", userId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });
}

/**
 * Two-sided reliability rating, computed server-side from claim outcomes:
 * - asPublisher: completed pickups vs claims the owner cancelled after accepting.
 * - asClaimer: completed pickups vs claims the user gave up after spending a token.
 * Queue-related cancellations and historical "unknown" cancellations are excluded.
 */
export function useUserReliabilityStats(userId: string | undefined | null) {
  return useQuery<ReliabilityStats>({
    queryKey: ["user-reliability-v2", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_user_reliability", {
        p_user_id: userId!,
      });
      if (error) throw error;
      const row: any = Array.isArray(data) ? data[0] : data;
      const pubC = row?.publisher_completed ?? 0;
      const pubF = row?.publisher_failed ?? 0;
      const claC = row?.claimer_completed ?? 0;
      const claF = row?.claimer_failed ?? 0;
      return {
        asPublisher: toRating(pubC, pubF),
        asClaimer: toRating(claC, claF),
        publishedCount: row?.published_count ?? 0,
      };
    },
  });
}
