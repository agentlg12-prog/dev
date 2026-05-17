import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect } from "react";

export interface ItemQuestion {
  id: string;
  item_id: string;
  content: string;
  answer: string | null;
  created_at: string;
  answered_at: string | null;
}

export const useItemQuestions = (itemId: string) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ["item-questions", itemId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("item_questions")
        .select("*")
        .eq("item_id", itemId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as ItemQuestion[];
    },
  });

  // Realtime: refresh public Q&A on insert/update/delete for this item
  useEffect(() => {
    if (!itemId) return;
    const channel = supabase
      .channel(`item-questions-${itemId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "item_questions", filter: `item_id=eq.${itemId}` },
        () => {
          queryClient.invalidateQueries({ queryKey: ["item-questions", itemId] });
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [itemId, queryClient]);

  const askQuestion = useMutation({
    mutationFn: async (content: string) => {
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase
        .from("item_questions")
        .insert({ item_id: itemId, content, asker_id: user.id });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["item-questions", itemId] });
    },
  });

  const answerQuestion = useMutation({
    mutationFn: async ({ questionId, answer }: { questionId: string; answer: string }) => {
      // Fetch current answer to support multiple replies (append).
      const { data: existing, error: fetchErr } = await supabase
        .from("item_questions")
        .select("answer")
        .eq("id", questionId)
        .single();
      if (fetchErr) throw fetchErr;
      const merged = existing?.answer
        ? `${existing.answer}\n${answer}`
        : answer;
      const { error } = await supabase
        .from("item_questions")
        .update({ answer: merged, answered_at: new Date().toISOString() })
        .eq("id", questionId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["item-questions", itemId] });
    },
  });

  return { questions, isLoading, askQuestion: askQuestion.mutate, answerQuestion: answerQuestion.mutate };
};

// Recent public questions asked by the current user (last 24h),
// used by the antispam filter to detect duplicates and burst sending.
export const useMyRecentQuestions = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-recent-questions", user?.id],
    enabled: !!user?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
      const { data, error } = await supabase
        .from("item_questions")
        .select("content, created_at")
        .eq("asker_id", user!.id)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as { content: string; created_at: string }[];
    },
  });
};
