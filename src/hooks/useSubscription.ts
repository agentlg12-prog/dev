import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { getStripeEnvironment } from "@/lib/stripe";

export interface Subscription {
  id: string;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  product_id: string;
  price_id: string;
  environment: string;
}

export function useSubscription() {
  const { user } = useAuth();
  const environment = getStripeEnvironment();

  const { data: subscription, isLoading } = useQuery({
    queryKey: ["subscription", user?.id, environment],
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase
        .from("subscriptions")
        .select("*")
        .eq("user_id", user.id)
        .eq("environment", environment)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as Subscription | null;
    },
    enabled: !!user,
  });

  const isActive = (() => {
    if (!subscription) return false;
    const periodValid =
      !subscription.current_period_end ||
      new Date(subscription.current_period_end) > new Date();
    if (["active", "trialing"].includes(subscription.status) && periodValid) return true;
    if (subscription.status === "canceled" && periodValid) return true;
    return false;
  })();

  return {
    subscription,
    isPremium: isActive,
    isLoading,
  };
}
