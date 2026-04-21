import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/hooks/useSubscription";
import { StripeEmbeddedCheckout } from "@/components/StripeEmbeddedCheckout";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Sparkles, Check, Crown } from "lucide-react";

export default function Premium() {
  const { user, loading } = useAuth();
  const { subscription, isPremium } = useSubscription();
  const navigate = useNavigate();
  const [showCheckout, setShowCheckout] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate("/login");
  }, [loading, user, navigate]);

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
            Sblocca tutti i tesori senza spendere token
          </p>
        </div>

        {isPremium ? (
          <div className="rounded-2xl border border-primary/40 bg-primary/5 p-6 text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium">
              <Sparkles className="w-4 h-4" />
              Premium attivo
            </div>
            <p className="text-foreground">
              Hai accesso illimitato agli sblocchi.
            </p>
            {subscription?.current_period_end && (
              <p className="text-sm text-muted-foreground">
                {subscription.cancel_at_period_end
                  ? `Termina il ${new Date(subscription.current_period_end).toLocaleDateString("it-IT")}`
                  : `Si rinnova il ${new Date(subscription.current_period_end).toLocaleDateString("it-IT")}`}
              </p>
            )}
            <Button variant="outline" className="rounded-lg" onClick={() => navigate("/profile")}>
              Torna al profilo
            </Button>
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
          <div className="rounded-2xl border border-border p-6 space-y-5">
            <div className="text-center">
              <p className="text-4xl font-bold text-foreground">€4,99<span className="text-base font-normal text-muted-foreground">/mese</span></p>
            </div>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <span className="text-foreground">Sblocchi illimitati: nessun token da spendere</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <span className="text-foreground">Badge Premium sul profilo</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <span className="text-foreground">Cancella in qualsiasi momento</span>
              </li>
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
        )}
      </main>
    </div>
  );
}
