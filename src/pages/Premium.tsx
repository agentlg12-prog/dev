import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/hooks/useSubscription";
import { usePremiumDailyUnlock } from "@/hooks/usePremiumDailyUnlock";
import { StripeEmbeddedCheckout } from "@/components/StripeEmbeddedCheckout";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Sparkles, Check, Crown, Settings } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getStripeEnvironment } from "@/lib/stripe";
import { toast } from "@/hooks/use-toast";
import { useI18n } from "@/i18n/I18nContext";

export default function Premium() {
  const { user, loading } = useAuth();
  const { subscription, isPremium } = useSubscription();
  const { usedToday } = usePremiumDailyUnlock();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [showCheckout, setShowCheckout] = useState(false);
  const [openingPortal, setOpeningPortal] = useState(false);

  const handleManage = async () => {
    setOpeningPortal(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-portal-session", {
        body: {
          environment: getStripeEnvironment(),
          returnUrl: `${window.location.origin}/premium`,
        },
      });
      if (error || !data?.url) throw new Error(error?.message || t("general.portal_error"));
      window.open(data.url, "_blank");
    } catch (e: any) {
      toast({ title: t("general.error"), description: e.message, variant: "destructive" });
    } finally {
      setOpeningPortal(false);
    }
  };

  useEffect(() => {
    if (!loading && !user) navigate("/login", { state: { from: location.pathname + location.search, reason: "premium" } });
  }, [loading, user, navigate, location]);

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background">
      <PaymentTestModeBanner />
      <Header />
      <main className="max-w-2xl mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/10 mb-4">
            <Crown className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">{t("premium.title")}</h1>
          <p className="text-muted-foreground">
            {t("premium.subtitle")}
          </p>
        </div>

        {isPremium ? (
          <div className="ui-card rounded-2xl border border-primary/40 bg-primary/5 p-6 text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium">
              <Sparkles className="w-4 h-4" />
              {t("premium.active")}
            </div>
            <p className="text-foreground">
              {usedToday
                ? t("premium.used_today")
                : t("premium.available_today")}
            </p>
            {subscription?.current_period_end && (
              <p className="text-sm text-muted-foreground">
                {subscription.cancel_at_period_end
                  ? t("premium.cancel_at").replace("{date}", new Date(subscription.current_period_end).toLocaleDateString("it-IT"))
                  : t("premium.renews_at").replace("{date}", new Date(subscription.current_period_end).toLocaleDateString("it-IT"))}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
              <Button className="rounded-lg gap-2" onClick={handleManage} disabled={openingPortal}>
                <Settings className="w-4 h-4" />
                {openingPortal ? t("premium.managing") : t("premium.manage")}
              </Button>
              <Button variant="outline" className="rounded-lg" onClick={() => navigate("/profile")}>
                {t("premium.back_profile")}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("premium.portal_note")}
            </p>
          </div>
        ) : showCheckout ? (
          <StripeEmbeddedCheckout
            priceId="premium_monthly"
            mode="subscription"
            customerEmail={user.email || undefined}
            userId={user.id}
            returnUrl={`${window.location.origin}/checkout/return?session_id={CHECKOUT_SESSION_ID}`}
          />
        ) : (
          <div className="ui-card rounded-2xl border border-border overflow-hidden">
            {/* Gradient header — gold/token accent */}
            <div className="relative bg-gradient-to-br from-primary/15 to-accent/40 px-6 pt-6 pb-5 text-center border-b border-border">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 mb-3 rounded-full bg-primary text-primary-foreground text-[11px] font-bold uppercase tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
                <Crown className="w-3.5 h-3.5" />
                {t("premium.title")}
              </div>
              <p className="text-4xl font-bold text-foreground">
                €4,99<span className="text-base font-normal text-muted-foreground">{t("premium.price_per_month")}</span>
              </p>
              <p className="text-xs text-muted-foreground mt-1">{t("premium.cancel_anytime")}</p>
            </div>

            <div className="p-6 space-y-5">
              <ul className="space-y-3">
                {[t("premium.benefit_unlock"), t("premium.benefit_badge")].map((benefit) => (
                  <li key={benefit} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-foreground text-sm">{benefit}</span>
                  </li>
                ))}
              </ul>
              <Button
                size="lg"
                className="w-full rounded-xl gap-2"
                onClick={() => setShowCheckout(true)}
              >
                <Sparkles className="w-4 h-4" />
                {t("premium.become")}
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
