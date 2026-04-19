import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";

export interface Item {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  image_urls: string[] | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
  created_at: string;
  category?: string | null;
  user_id?: string;
}

export const useItems = () => {
  return useQuery({
    queryKey: ["items"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("items")
        .select("*")
        .eq("status", "available")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Item[];
    },
  });
};
