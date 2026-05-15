import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect } from "react";

export interface Message {
  id: string;
  claim_id: string;
  item_id: string;
  sender_id: string;
  content: string;
  created_at: string;
}

export const useClaimChat = (claimId: string | null) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ["claim-messages", claimId],
    queryFn: async () => {
      if (!claimId) return [];
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("claim_id", claimId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as Message[];
    },
    enabled: !!claimId && !!user,
  });

  // Realtime subscription
  useEffect(() => {
    if (!claimId) return;
    const channel = supabase
      .channel(`claim-chat-${claimId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `claim_id=eq.${claimId}` },
        () => {
          queryClient.invalidateQueries({ queryKey: ["claim-messages", claimId] });
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [claimId, queryClient]);

  const sendMessage = useMutation({
    mutationFn: async ({ content, itemId }: { content: string; itemId: string }) => {
      if (!user || !claimId) throw new Error("Missing data");
      console.log("[chat] inserting message", { claimId, itemId, sender: user.id });
      const { error } = await supabase.from("messages").insert({
        claim_id: claimId,
        item_id: itemId,
        sender_id: user.id,
        content,
      });
      if (error) {
        console.error("[chat] insert error", error);
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["claim-messages", claimId] });
    },
    onError: (err: any) => {
      console.error("[chat] sendMessage onError", err);
    },
  });

  return { messages, isLoading, sendMessage: sendMessage.mutate };
};
