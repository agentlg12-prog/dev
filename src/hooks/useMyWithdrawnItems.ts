import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Item } from "@/hooks/useItems";

export const useMyWithdrawnItems = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-withdrawn-items", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("items")
        .select("*")
        .eq("user_id", user!.id)
        .in("status", ["withdrawn", "pickup_failed"])
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data as Item[];
    },
    enabled: !!user,
  });
};
