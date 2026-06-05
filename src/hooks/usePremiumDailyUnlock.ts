import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/hooks/useSubscription";

// Returns true if the given ISO timestamp falls on the current calendar day
// in Europe/Rome (matches the DB-side enforcement timezone).
function isSameRomeDay(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(new Date(iso)) === fmt.format(new Date());
}

export function usePremiumDailyUnlock() {
  const { user } = useAuth();
  const { isPremium } = useSubscription();
  const queryClient = useQueryClient();

  const { data: lastUnlockAt } = useQuery({
    queryKey: ["premium-daily-unlock", user?.id],
    queryFn: async () => {
      if (!user) return null;
      // premium_last_unlock_at is no longer directly SELECTable by clients
      // (privacy); read own value via a SECURITY DEFINER function.
      const { data, error } = await supabase.rpc("get_my_premium_last_unlock");
      if (error) throw error;
      return (data as string | null) ?? null;
    },
    enabled: !!user && isPremium,
  });

  const usedToday = isPremium && isSameRomeDay(lastUnlockAt);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["premium-daily-unlock", user?.id] });

  return { usedToday, lastUnlockAt: lastUnlockAt ?? null, refresh };
}