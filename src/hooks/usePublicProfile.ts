import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface PublicProfileData {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  country: string | null;
  points: number;
}

export interface ReliabilityStats {
  publishedCount: number;
  completedCount: number;
  ownerCancelledCount: number;
  /** 0..5 stars, derived from completion ratio. */
  rating: number;
  /** Total interactions used to compute the rating. */
  sampleSize: number;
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
 * Reliability rating derived from publicly visible data:
 * - completed pickups boost trust
 * - claims cancelled while items were in negotiation reduce it
 * - owners with no history get a neutral 4.0
 */
export function useUserReliability(userId: string | undefined | null) {
  return useQuery<ReliabilityStats>({
    queryKey: ["user-reliability", userId],
    enabled: !!userId,
    queryFn: async () => {
      // Items the user has published
      const { data: items, error: e1 } = await supabase
        .from("items")
        .select("id, status")
        .eq("user_id", userId!);
      if (e1) throw e1;

      const itemIds = (items || []).map((i: any) => i.id);
      const publishedCount = itemIds.length;

      let completedCount = 0;
      let ownerCancelledCount = 0;

      if (itemIds.length > 0) {
        const { data: claims, error: e2 } = await supabase
          .from("claims")
          .select("status, item_id")
          .in("item_id", itemIds);
        if (e2) throw e2;
        for (const c of claims || []) {
          if (c.status === "completed") completedCount++;
          else if (c.status === "cancelled") ownerCancelledCount++;
        }
      }

      const sampleSize = completedCount + ownerCancelledCount;
      let rating = 4; // neutral default
      if (sampleSize > 0) {
        const ratio = completedCount / sampleSize;
        // Map 0..1 ratio to 2..5 stars (so a brand-new user isn't crushed)
        rating = 2 + ratio * 3;
      }
      return {
        publishedCount,
        completedCount,
        ownerCancelledCount,
        rating: Math.round(rating * 10) / 10,
        sampleSize,
      };
    },
  });
}
