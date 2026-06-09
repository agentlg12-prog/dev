import { useSearchParams, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState } from "react";
import { StripeEmbeddedCheckout } from "@/components/StripeEmbeddedCheckout";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import Header from "@/components/Header";
import { useI18n } from "@/i18n/I18nContext";
import { Button } from "@/components/ui/button";
import { getLocalCurrency } from "@/lib/currency";

const TOKEN_PRICE_MAP: Record<string, { priceId: string; amount: number; unitPrice: number; discount: number }> = {
  "1":  { priceId: "token_1",  amount: 1,  unitPrice: 0.99, discount: 0 },
  "5":  { priceId: "token_5",  amount: 5,  unitPrice: 0.99, discount: 10 },
  "10": { priceId: "token_10", amount: 10, unitPrice: 0.99, discount: 15 },
  "20": { priceId: "token_20", amount: 20, unitPrice: 0.99, discount: 25 },
};

function formatPrice(price: number, symbol: string): string {
  if (symbol === "€") return `${price.toFixed(2).replace(".", ",")} €`;
  if (symbol === "¥") return `${symbol}${Math.round(price)}`;
  return `${symbol}${price.toFixed(2)}`;
}

export default function Checkout() {
  const [searchParams] = useSearchParams();
  const pkg = searchParams.get("pkg") || "1";
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();
  const { symbol } = getLocalCurrency();

  const tokenPkg = TOKEN_PRICE_MAP[pkg];
  const [consented, setConsented] = useState(false);

  useEffect(() => {
    if (!user) navigate("/login", { state: { from: location.pathname + location.search, reason: "checkout" } });
  }, [user, navigate, location]);

  if (!user || !tokenPkg) return null;

  const totalPrice = formatPrice(
    Math.round(tokenPkg.amount * tokenPkg.unitPrice * (1 - tokenPkg.discount / 100) * 100) / 100,
    symbol
  );

  // Pre-contractual information + consent step
  if (!consented) {
    return (
      <div className="min-h-screen bg-background">
        <PaymentTestModeBanner />
        <Header />
        <main className="max-w-lg mx-auto px-4 py-8 space-y-6">
          <h1 className="text-xl font-bold text-foreground text-center">
            {t("checkout.consent_title")}
          </h1>

          {/* Pre-contractual info */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <h2 className="font-semibold text-foreground text-sm">{t("checkout.consent_summary")}</h2>
            <div className="space-y-2 text-sm text-muted-foreground">
              <div className="flex justify-between">
                <span>{t("checkout.consent_qty")}</span>
                <span className="font-medium text-foreground">{tokenPkg.amount} {t("shop.tokens")}</span>
              </div>
              {tokenPkg.discount > 0 && (
                <div className="flex justify-between">
                  <span>{t("checkout.consent_discount")}</span>
                  <span className="font-medium text-primary">-{tokenPkg.discount}%</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 font-semibold">
                <span>{t("checkout.consent_total")}</span>
                <span className="text-foreground">{totalPrice}</span>
              </div>
            </div>
          </div>

          {/* Key nature & conditions */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <h2 className="font-semibold text-foreground text-sm">{t("checkout.consent_key_info_title")}</h2>
            <ul className="space-y-2 text-sm text-muted-foreground list-disc list-inside">
              <li>{t("checkout.consent_key_info_1")}</li>
              <li>{t("checkout.consent_key_info_2")}</li>
              <li>{t("checkout.consent_key_info_3")}</li>
            </ul>
          </div>

          {/* Professional identity */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-2">
            <h2 className="font-semibold text-foreground text-sm">{t("checkout.consent_seller_title")}</h2>
            <p className="text-sm text-muted-foreground">{t("checkout.consent_seller_info")}</p>
          </div>

          {/* Consent to immediate execution */}
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="consent-waiver"
                checked={consented}
                onChange={(e) => setConsented(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
              />
              <label htmlFor="consent-waiver" className="text-sm text-foreground leading-relaxed cursor-pointer select-none">
                {t("checkout.consent_waiver_text")}
              </label>
            </div>
            <p className="text-xs text-muted-foreground">{t("checkout.consent_waiver_note")}</p>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => navigate("/keys")}>
              {t("checkout.consent_cancel")}
            </Button>
            <Button className="flex-1" disabled={!consented} onClick={() => setConsented(true)}>
              {t("checkout.consent_proceed")}
            </Button>
          </div>
        </main>
      </div>
    );
  }

  // Stripe checkout — only shown after consent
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
