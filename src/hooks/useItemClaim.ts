import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";

export interface Claim {
  id: string;
  item_id: string;
  claimer_id: string;
  status: string;
  expires_at: string;
  created_at: string;
}

export const useItemClaim = (itemId: string) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Get active claim (pending) for this item
  const { data: activeClaim } = useQuery({
    queryKey: ["item-active-claim", itemId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("claims")
        .select("*")
        .eq("item_id", itemId)
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as Claim | null;
    },
  });

  // Get queue count for this item
  const { data: queueCount = 0 } = useQuery({
    queryKey: ["item-queue-count", itemId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("claims")
        .select("*", { count: "exact", head: true })
        .eq("item_id", itemId)
        .eq("status", "pending");
      if (error) throw error;
      return count ?? 0;
    },
  });

  // Check if current user has a pending claim
  const { data: userClaim } = useQuery({
    queryKey: ["user-claim", itemId, user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase
        .from("claims")
        .select("*")
        .eq("item_id", itemId)
        .eq("claimer_id", user.id)
        .eq("status", "pending")
        .maybeSingle();
      if (error) throw error;
      return data as Claim | null;
    },
    enabled: !!user,
  });

  const createClaim = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not authenticated");
      const { data, error } = await supabase
        .from("claims")
        .insert({ item_id: itemId, claimer_id: user.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["item-active-claim", itemId] });
      queryClient.invalidateQueries({ queryKey: ["item-queue-count", itemId] });
      queryClient.invalidateQueries({ queryKey: ["user-claim", itemId, user?.id] });
    },
  });

  const currentActiveClaim = activeClaim ?? null;
  const currentUserClaim = userClaim ?? null;

  const isInNegotiation = !!currentActiveClaim;
  const isUserClaimer =
    !!currentActiveClaim &&
    !!currentUserClaim &&
    currentUserClaim.id === currentActiveClaim.id;
  const isUserInQueue = !!currentUserClaim && !isUserClaimer;

  return {
    activeClaim: currentActiveClaim,
    userClaim: currentUserClaim,
    queueCount,
    isInNegotiation,
    isUserClaimer,
    isUserInQueue,
    createClaim: createClaim.mutate,
    isCreating: createClaim.isPending,
  };
};
