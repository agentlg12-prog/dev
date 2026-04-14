import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";

export const useItemLikes = (itemId: string) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: likesCount = 0 } = useQuery({
    queryKey: ["item-likes-count", itemId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("item_likes")
        .select("*", { count: "exact", head: true })
        .eq("item_id", itemId);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const { data: isLiked = false } = useQuery({
    queryKey: ["item-liked", itemId, user?.id],
    queryFn: async () => {
      if (!user) return false;
      const { data, error } = await supabase
        .from("item_likes")
        .select("id")
        .eq("item_id", itemId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
    enabled: !!user,
  });

  const toggleLike = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not authenticated");
      if (isLiked) {
        const { error } = await supabase
          .from("item_likes")
          .delete()
          .eq("item_id", itemId)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("item_likes")
          .insert({ item_id: itemId, user_id: user.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["item-likes-count", itemId] });
      queryClient.invalidateQueries({ queryKey: ["item-liked", itemId, user?.id] });
    },
  });

  return { likesCount, isLiked, toggleLike: toggleLike.mutate };
};
