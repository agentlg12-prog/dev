import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

interface ClaimWithTitle {
  id: string;
  item_id: string;
  claimer_id: string;
  status: string;
  expires_at: string;
  created_at: string;
  item_title?: string;
  item_image_url?: string | null;
  item_address?: string | null;
}

export const useMyClaims = () => {
  const { user } = useAuth();

  // Claims I made (as claimer)
  const { data: myClaims = [] } = useQuery({
    queryKey: ["my-claims", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("claims")
        .select("*, items(title, image_url, address)")
        .eq("claimer_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).map((c: any) => ({
        ...c,
        item_title: c.items?.title,
        item_image_url: c.items?.image_url,
        item_address: c.items?.address,
      })) as ClaimWithTitle[];
    },
    enabled: !!user,
  });

  // Claims on my items (as owner)
  const { data: claimsOnMyItems = [] } = useQuery({
    queryKey: ["claims-on-my-items", user?.id],
    queryFn: async () => {
      if (!user) return [];
      // Get my item IDs first
      const { data: items, error: itemsErr } = await supabase
        .from("items")
        .select("id, title, image_url, address")
        .eq("user_id", user.id);
      if (itemsErr) throw itemsErr;
      if (!items?.length) return [];

      const itemMap = Object.fromEntries(items.map((i) => [i.id, i]));
      const { data, error } = await supabase
        .from("claims")
        .select("*")
        .in("item_id", items.map((i) => i.id))
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).map((c: any) => ({
        ...c,
        item_title: itemMap[c.item_id]?.title,
        item_image_url: itemMap[c.item_id]?.image_url,
        item_address: itemMap[c.item_id]?.address,
      })) as ClaimWithTitle[];
    },
    enabled: !!user,
  });

  const activeClaims = myClaims.filter((c) => c.status === "pending");
  const pastClaims = myClaims.filter((c) => c.status !== "pending");

  return { activeClaims, pastClaims, claimsOnMyItems };
};
