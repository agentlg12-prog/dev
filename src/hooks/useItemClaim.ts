import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useUserTokens } from "@/hooks/useUserTokens";
import { useSubscription } from "@/hooks/useSubscription";
import { toast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";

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
  const { balance } = useUserTokens();
  const { isPremium } = useSubscription();
  const navigate = useNavigate();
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
      if (!isPremium && balance < 1) {
        toast({ title: "Token insufficienti", description: "Acquista token o passa a Premium per sblocchi illimitati.", variant: "destructive" });
        navigate("/premium");
        throw new Error("redirect");
      }
      const { data, error } = await supabase.rpc("claim_item", {
        p_item_id: itemId,
        p_claimer_id: user.id,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["item-active-claim", itemId] });
      queryClient.invalidateQueries({ queryKey: ["user-claim", itemId, user?.id] });
      queryClient.invalidateQueries({ queryKey: ["user-tokens"] });
      queryClient.invalidateQueries({ queryKey: ["item", itemId] });
    },
    onError: (error: any) => {
      if (error?.message === "redirect") return;
      if (error?.message?.includes("insufficient_tokens")) {
        navigate("/tokens");
      } else if (error?.message?.includes("item_already_claimed") || error?.message?.includes("item_not_available")) {
        toast({ title: "Non disponibile", description: "Questo oggetto è già stato reclamato da qualcun altro.", variant: "destructive" });
      } else {
        toast({ title: "Errore", description: error.message, variant: "destructive" });
      }
    },
  });

  const confirmPickup = useMutation({
    mutationFn: async (claimId: string) => {
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase.rpc("confirm_pickup", {
        p_claim_id: claimId,
        p_user_id: user.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["item-active-claim", itemId] });
      queryClient.invalidateQueries({ queryKey: ["user-claim", itemId, user?.id] });
      queryClient.invalidateQueries({ queryKey: ["item", itemId] });
      toast({ title: "Ritiro confermato! 🎉", description: "Lo scambio è stato completato con successo." });
    },
    onError: (error: any) => {
      toast({ title: "Errore", description: error.message, variant: "destructive" });
    },
  });

  const cancelClaim = useMutation({
    mutationFn: async (claimId: string) => {
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase.rpc("cancel_claim", {
        p_claim_id: claimId,
        p_user_id: user.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["item-active-claim", itemId] });
      queryClient.invalidateQueries({ queryKey: ["user-claim", itemId, user?.id] });
      queryClient.invalidateQueries({ queryKey: ["user-tokens"] });
      queryClient.invalidateQueries({ queryKey: ["item", itemId] });
      toast({ title: "Claim annullato", description: "Il token è stato rimborsato e l'oggetto è tornato disponibile." });
    },
    onError: (error: any) => {
      toast({ title: "Errore", description: error.message, variant: "destructive" });
    },
  });

  const currentActiveClaim = activeClaim ?? null;
  const currentUserClaim = userClaim ?? null;

  const isInNegotiation = !!currentActiveClaim;
  const isUserClaimer =
    !!currentActiveClaim &&
    !!currentUserClaim &&
    currentUserClaim.id === currentActiveClaim.id;

  return {
    activeClaim: currentActiveClaim,
    userClaim: currentUserClaim,
    isInNegotiation,
    isUserClaimer,
    createClaim: createClaim.mutate,
    isCreating: createClaim.isPending,
    cancelClaim: cancelClaim.mutate,
    isCancelling: cancelClaim.isPending,
    confirmPickup: confirmPickup.mutate,
    isConfirming: confirmPickup.isPending,
  };
};
