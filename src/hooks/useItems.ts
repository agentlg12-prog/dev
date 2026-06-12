import { supabase } from "@/integrations/supabase/client";
import { useInfiniteQuery } from "@tanstack/react-query";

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
  distance_km?: number | null;
  total_count?: number;
}

interface GetItemsParams {
  cursorCreatedAt?: string | null;
  cursorId?: string | null;
  category?: string | null;
  userLat?: number | null;
  userLng?: number | null;
  radiusKm?: number | null;
}

interface GetItemsResult {
  items: Item[];
  total_count: number;
  has_more: boolean;
}

const PAGE_SIZE = 20;

export const getItemsPage = async (params: GetItemsParams = {}): Promise<GetItemsResult> => {
  const { data, error } = await supabase.rpc("get_items_paginated", {
    p_limit: PAGE_SIZE,
    p_cursor_created_at: params.cursorCreatedAt ?? null,
    p_cursor_id: params.cursorId ?? null,
    p_category: params.category ?? null,
    p_user_lat: params.userLat ?? null,
    p_user_lng: params.userLng ?? null,
    p_radius_km: params.radiusKm ?? null,
  });

  if (error) throw error;

  return {
    items: (data?.items ?? []) as Item[],
    total_count: data?.total_count ?? 0,
    has_more: data?.has_more ?? false,
  };
};

interface UseItemsOptions {
  category?: string | null;
  userLat?: number | null;
  userLng?: number | null;
  radiusKm?: number | null;
  enabled?: boolean;
}

export const useItems = (options: UseItemsOptions = {}) => {
  const { category, userLat, userLng, radiusKm, enabled = true } = options;

  return useInfiniteQuery({
    queryKey: ["items", "paginated", { category, userLat, userLng, radiusKm }],
    queryFn: async ({ pageParam }) => {
      return getItemsPage({
        cursorCreatedAt: pageParam?.cursorCreatedAt ?? null,
        cursorId: pageParam?.cursorId ?? null,
        category: category ?? null,
        userLat: userLat ?? null,
        userLng: userLng ?? null,
        radiusKm: radiusKm ?? null,
      });
    },
    initialPageParam: undefined as { cursorCreatedAt: string; cursorId: string } | undefined,
    getNextPageParam: (lastPage) => {
      if (!lastPage.has_more || lastPage.items.length === 0) return undefined;
      const lastItem = lastPage.items[lastPage.items.length - 1];
      return {
        cursorCreatedAt: lastItem.created_at,
        cursorId: lastItem.id,
      };
    },
    enabled,
  });
};
