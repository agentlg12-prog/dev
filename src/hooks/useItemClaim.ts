import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useUserTokens } from "@/hooks/useUserTokens";
import { useSubscription } from "@/hooks/useSubscription";
import { usePremiumDailyUnlock } from "@/hooks/usePremiumDailyUnlock";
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
  const { usedToday: premiumUsedToday, refresh: refreshPremiumDaily } = usePremiumDailyUnlock();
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
        .in("status", ["pending", "queued"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as Claim | null;
    },
    enabled: !!user,
  });

  // Queue position for current user (if queued)
  const { data: queuePosition } = useQuery({
    queryKey: ["queue-position", itemId, user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase.rpc("get_queue_position", {
        p_item_id: itemId,
        p_user_id: user.id,
      });
      if (error) throw error;
      return (data as number | null) ?? null;
    },
    enabled: !!user && userClaim?.status === "queued",
  });

  // Total queue size
  const { data: queueSize = 0 } = useQuery({
    queryKey: ["queue-size", itemId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("claims")
        .select("id", { count: "exact", head: true })
        .eq("item_id", itemId)
        .eq("status", "queued");
      if (error) throw error;
      return count ?? 0;
    },
  });

  const createClaim = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not authenticated");
      if (isPremium && premiumUsedToday) {
        toast({
          title: "Sblocco giornaliero esaurito",
          description: "Hai già usato il tuo sblocco Premium di oggi. Torna domani.",
          variant: "destructive",
        });
        throw new Error("premium_daily_limit_reached");
      }
      if (!isPremium && balance < 1) {
        toast({ title: "Token insufficienti", description: "Acquista Token per sbloccare questo oggetto.", variant: "destructive" });
        navigate("/tokens");
        throw new Error("redirect");
      }
      const { data, error } = await supabase.rpc("claim_item", {
        p_item_id: itemId,
        p_claimer_id: user.id,
      });
      if (error) throw error;
      const claimId = data as unknown as string;
      if (claimId) {
        const { data: claimRow } = await supabase
          .from("claims")
          .select("status")
          .eq("id", claimId)
          .maybeSingle();
        if (claimRow?.status === "pending") {
          await supabase.from("messages").insert({
            claim_id: claimId,
            item_id: itemId,
            sender_id: user.id,
            content:
              "Ciao! Ho sbloccato il tuo oggetto e sono interessato al ritiro.\nPuoi condividere disponibilità, luogo di ritiro ed eventuali dettagli utili?",
          });
        }
      }
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["item-active-claim", itemId] });
      queryClient.invalidateQueries({ queryKey: ["user-claim", itemId, user?.id] });
      queryClient.invalidateQueries({ queryKey: ["user-tokens"] });
      queryClient.invalidateQueries({ queryKey: ["item", itemId] });
      if (isPremium) {
        refreshPremiumDaily();
        toast({
          title: "Sblocco usato",
          description: "Hai usato il tuo sblocco Premium giornaliero.",
        });
      }
    },
    onError: (error: any) => {
      if (error?.message === "redirect" || error?.message === "premium_daily_limit_reached") return;
      if (error?.message?.includes("insufficient_tokens")) {
        navigate("/tokens");
      } else if (error?.message?.includes("premium_daily_limit_reached")) {
        refreshPremiumDaily();
        toast({
          title: "Sblocco giornaliero esaurito",
          description: "Hai già usato il tuo sblocco Premium di oggi. Torna domani.",
          variant: "destructive",
        });
      } else if (error?.message?.includes("item_already_claimed") || error?.message?.includes("item_not_available")) {
        queryClient.invalidateQueries({ queryKey: ["item", itemId] });
      } else if (error?.message?.includes("item_not_found")) {
        queryClient.invalidateQueries({ queryKey: ["item", itemId] });
      } else if (error?.message?.includes("already_claimed_by_user")) {
        toast({ title: "Già in coda", description: "Hai già un claim attivo su questo oggetto.", variant: "destructive" });
      } else if (error?.message?.includes("cannot_claim_own_item")) {
        toast({ title: "Non permesso", description: "Non puoi reclamare un tuo oggetto.", variant: "destructive" });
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
      toast({ title: "Claim annullato", description: "Il Token è stato rimborsato e l'oggetto è tornato disponibile." });
    },
    onError: (error: any) => {
      toast({ title: "Errore", description: error.message, variant: "destructive" });
    },
  });

  const currentActiveClaim = activeClaim ?? null;
  const currentUserClaim = userClaim ?? null;

  const isInNegotiation = !!currentActiveClaim;
  const isUserQueued = currentUserClaim?.status === "queued";
  const isUserClaimer =
    !isUserQueued &&
    !!currentActiveClaim &&
    !!currentUserClaim &&
    currentUserClaim.id === currentActiveClaim.id;

  return {
    activeClaim: currentActiveClaim,
    userClaim: currentUserClaim,
    isInNegotiation,
    isUserClaimer,
    isUserQueued,
    queuePosition: queuePosition ?? null,
    queueSize: queueSize ?? 0,
    createClaim: createClaim.mutate,
    isCreating: createClaim.isPending,
    cancelClaim: cancelClaim.mutate,
    isCancelling: cancelClaim.isPending,
    confirmPickup: confirmPickup.mutate,
    isConfirming: confirmPickup.isPending,
  };
};
