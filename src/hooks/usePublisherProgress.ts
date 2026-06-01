import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Returns the publisher's pickup milestone progress (X out of 3).
 * Every 3 completed pickups as item owner = 1 token reward.
 */
export function usePublisherProgress() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["publisher-progress", user?.id],
    queryFn: async () => {
      if (!user) return { completed: 0, progress: 0, nextIn: 3 };

      const { data, error } = await supabase.rpc(
        "get_publisher_completed_count" as any,
        { p_user_id: user.id }
      );
      if (error) throw error;

      const completed = (data as number) ?? 0;
      const progress = completed % 3;
      const nextIn = progress === 0 && completed > 0 ? 3 : 3 - progress;

      return { completed, progress, nextIn };
    },
    enabled: !!user,
  });
}
