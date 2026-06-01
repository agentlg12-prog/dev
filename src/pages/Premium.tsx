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

export default function Premium() {
  const { user, loading } = useAuth();
  const { subscription, isPremium } = useSubscription();
  const { usedToday } = usePremiumDailyUnlock();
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
      if (error || !data?.url) throw new Error(error?.message || "Errore portale");
      window.open(data.url, "_blank");
    } catch (e: any) {
      toast({ title: "Errore", description: e.message, variant: "destructive" });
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
          <h1 className="text-3xl font-bold text-foreground mb-2">Premium</h1>
          <p className="text-muted-foreground">
            1 sblocco gratis al giorno senza spendere Token
          </p>
        </div>

        {isPremium ? (
          <div className="ui-card rounded-2xl border border-primary/40 bg-primary/5 p-6 text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium">
              <Sparkles className="w-4 h-4" />
              Premium attivo
            </div>
            <p className="text-foreground">
              {usedToday
                ? "Hai già usato il tuo sblocco gratuito di oggi. Si ricarica a mezzanotte."
                : "Hai 1 sblocco gratuito disponibile oggi."}
            </p>
            {subscription?.current_period_end && (
              <p className="text-sm text-muted-foreground">
                {subscription.cancel_at_period_end
                  ? `Termina il ${new Date(subscription.current_period_end).toLocaleDateString("it-IT")}`
                  : `Si rinnova il ${new Date(subscription.current_period_end).toLocaleDateString("it-IT")}`}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
              <Button className="rounded-lg gap-2" onClick={handleManage} disabled={openingPortal}>
                <Settings className="w-4 h-4" />
                {openingPortal ? "Apertura..." : "Gestisci abbonamento"}
              </Button>
              <Button variant="outline" className="rounded-lg" onClick={() => navigate("/profile")}>
                Torna al profilo
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Il portale si apre in una nuova scheda. Per cambiare piano, aggiornare il metodo di pagamento o annullare.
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
                Premium
              </div>
              <p className="text-4xl font-bold text-foreground">
                €4,99<span className="text-base font-normal text-muted-foreground">/mese</span>
              </p>
              <p className="text-xs text-muted-foreground mt-1">Disdici quando vuoi, nessun vincolo</p>
            </div>

            <div className="p-6 space-y-5">
              <ul className="space-y-3">
                {[
                  "1 sblocco gratis al giorno: nessun Token da spendere",
                  "Priorità in coda sugli oggetti già richiesti",
                  "Badge Premium sul profilo",
                ].map((benefit) => (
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
                Diventa Premium
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
