import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Item } from "@/hooks/useItems";

export const useMyFavorites = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-favorites", user?.id],
    queryFn: async () => {
      if (!user) return [];
      // Get liked item IDs
      const { data: likes, error: likesErr } = await supabase
        .from("item_likes")
        .select("item_id")
        .eq("user_id", user.id);
      if (likesErr) throw likesErr;
      if (!likes.length) return [];

      const ids = likes.map((l) => l.item_id);
      const { data, error } = await supabase
        .from("items")
        .select("*")
        .in("id", ids)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Item[];
    },
    enabled: !!user,
  });
};
