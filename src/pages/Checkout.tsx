import { useSearchParams, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect } from "react";
import { StripeEmbeddedCheckout } from "@/components/StripeEmbeddedCheckout";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import Header from "@/components/Header";
import { useI18n } from "@/i18n/I18nContext";

const TOKEN_PRICE_MAP: Record<string, { priceId: string; amount: number }> = {
  "1": { priceId: "token_1", amount: 1 },
  "5": { priceId: "token_5", amount: 5 },
  "10": { priceId: "token_10", amount: 10 },
  "20": { priceId: "token_20", amount: 20 },
};

export default function Checkout() {
  const [searchParams] = useSearchParams();
  const pkg = searchParams.get("pkg") || "1";
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();

  const tokenPkg = TOKEN_PRICE_MAP[pkg];

  useEffect(() => {
    if (!user) navigate("/login", { state: { from: location.pathname + location.search, reason: "checkout" } });
  }, [user, navigate, location]);

  if (!user || !tokenPkg) return null;

  return (
    <div className="min-h-screen bg-background">
      <PaymentTestModeBanner />
      <Header />
      <main className="max-w-2xl mx-auto px-4 py-8">
        <h1 className="text-xl font-bold text-foreground mb-4 text-center">
          {t("checkout.buying")} {tokenPkg.amount} {t("shop.tokens")}
        </h1>
        <StripeEmbeddedCheckout
          priceId={tokenPkg.priceId}
          customerEmail={user.email || undefined}
          userId={user.id}
          tokenAmount={tokenPkg.amount}
          returnUrl={`${window.location.origin}/checkout/return?session_id={CHECKOUT_SESSION_ID}`}
        />
      </main>
    </div>
  );
}
