import { ShoppingCart, Check, Crown, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useUserTokens } from "@/hooks/useUserTokens";
import { useSubscription } from "@/hooks/useSubscription";
import { useNavigate } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { getLocalCurrency } from "@/lib/currency";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import Header from "@/components/Header";
import logoImg from "@/assets/logo.png";

const TOKEN_PACKAGES = [
  { amount: 1, discount: 0 },
  { amount: 5, discount: 10 },
  { amount: 10, discount: 15 },
  { amount: 20, discount: 25 },
];

function getPrice(amount: number, discount: number, basePrice: number): number {
  const total = amount * basePrice;
  return Math.round((total * (1 - discount / 100)) * 100) / 100;
}

function formatPrice(price: number, symbol: string): string {
  if (symbol === "€") return `${price.toFixed(2).replace(".", ",")} €`;
  if (symbol === "¥") return `${symbol}${Math.round(price)}`;
  return `${symbol}${price.toFixed(2)}`;
}

function getBasePrice(symbol: string): number {
  if (symbol === "¥") return 150;
  return 0.99;
}

const TokenShop = () => {
  const { user } = useAuth();
  const { balance } = useUserTokens();
  const { isPremium } = useSubscription();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { symbol } = getLocalCurrency();
  const basePrice = getBasePrice(symbol);

  const handlePurchase = (amount: number) => {
    if (!user) {
      navigate("/login");
      return;
    }
    navigate(`/checkout?pkg=${amount}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <PaymentTestModeBanner />
      <Header />
      <main className="max-w-4xl mx-auto px-4 py-8">
        {/* Title */}
        <div className="text-center mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">{t("shop.title")}</h1>
          <p className="text-muted-foreground">{t("shop.subtitle")}</p>
        </div>

        {/* Balance */}
        {user && (
          <Card className="mb-4 overflow-hidden border-0 bg-gradient-to-br from-primary/15 via-primary/5 to-accent/20 shadow-sm">
            <CardContent className="flex items-center gap-3 py-4 px-4">
              <div className="relative shrink-0">
                <div className="absolute inset-0 rounded-full bg-primary/30 blur-md" />
                <div className="relative w-12 h-12 rounded-full bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center ring-2 ring-primary/40">
                  <img src={logoImg} alt="Token" className="w-8 h-8" />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  {t("shop.your_balance")}
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-foreground leading-none">{balance}</span>
                  <span className="text-xs text-muted-foreground">{t("shop.token_label")}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Premium banner */}
        <Card
          className="relative mb-6 cursor-pointer overflow-hidden border-0 bg-gradient-to-br from-primary via-primary/90 to-primary/70 text-primary-foreground shadow-lg transition-all hover:shadow-xl hover:scale-[1.01]"
          onClick={() => navigate("/premium")}
        >
          {/* decorative glow */}
          <div className="pointer-events-none absolute -top-10 -right-10 w-40 h-40 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-12 -left-8 w-32 h-32 rounded-full bg-white/5 blur-2xl" />
          <CardContent className="relative flex items-center justify-between gap-3 py-4 px-4 sm:px-5 sm:py-5">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0 ring-1 ring-white/30">
                <Crown className="w-5 h-5 sm:w-6 sm:h-6 text-primary-foreground" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-primary-foreground text-sm sm:text-base flex items-center gap-1.5 flex-wrap">
                  <span className="truncate">{isPremium ? "Premium attivo" : "Sblocchi illimitati"}</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-primary-foreground/95 text-primary text-[9px] font-bold uppercase tracking-wide shrink-0">
                    Premium
                  </span>
                </p>
                {isPremium && (
                  <p className="text-[11px] sm:text-sm text-primary-foreground/85 line-clamp-2 sm:truncate">
                    Sblocchi illimitati senza spendere token
                  </p>
                )}
                {!isPremium && (
                  <p className="text-[11px] sm:text-sm text-primary-foreground/85 font-medium">€4,99/mese</p>
                )}
              </div>
            </div>
            {isPremium && (
              <Button size="sm" variant="secondary" className="rounded-lg gap-1 shrink-0 px-2.5 sm:px-3 text-xs">
                <Sparkles className="w-3.5 h-3.5" />
                Gestisci
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Packages */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {TOKEN_PACKAGES.map((pkg) => {
            const price = getPrice(pkg.amount, pkg.discount, basePrice);
            const originalPrice = pkg.amount * basePrice;
            const isBest = pkg.amount === 20;

            return (
              <Card
                key={pkg.amount}
                className={`relative overflow-hidden transition-all hover:shadow-lg ${
                  isBest ? "border-primary ring-2 ring-primary/20" : "border-border"
                }`}
              >
                {pkg.discount > 0 && (
                  <div className="absolute top-2 right-2 bg-primary text-primary-foreground text-xs font-bold px-2 py-0.5 rounded-full">
                    -{pkg.discount}%
                  </div>
                )}
                {isBest && (
                  <div className="bg-primary text-primary-foreground text-xs font-bold text-center py-1">
                    {t("shop.best_value")}
                  </div>
                )}
                <CardHeader className="pb-2 pt-4">
                  <div className="flex justify-center mb-2">
                    <img src={logoImg} alt="Token" className="w-12 h-12 opacity-80" />
                  </div>
                  <CardTitle className="text-center text-2xl font-bold">{pkg.amount}</CardTitle>
                  <p className="text-center text-xs text-muted-foreground">{t("shop.tokens")}</p>
                </CardHeader>
                <CardContent className="text-center pb-4 space-y-2">
                  {pkg.discount > 0 && (
                    <p className="text-xs text-muted-foreground line-through">
                      {formatPrice(originalPrice, symbol)}
                    </p>
                  )}
                  <p className="text-lg font-bold text-foreground">
                    {formatPrice(price, symbol)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {formatPrice(price / pkg.amount, symbol)}/{t("shop.each")}
                  </p>
                  <Button
                    size="sm"
                    className="w-full mt-2 rounded-lg text-xs"
                    onClick={() => handlePurchase(pkg.amount)}
                  >
                    <ShoppingCart className="w-3.5 h-3.5 mr-1" />
                    {t("shop.buy")}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Info */}
        <div className="mt-8 space-y-3">
          {["shop.info1", "shop.info2", "shop.info3"].map((key) => (
            <div key={key} className="flex items-start gap-2 text-sm text-muted-foreground">
              <Check className="w-4 h-4 mt-0.5 text-primary flex-shrink-0" />
              <span>{t(key)}</span>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
};

export default TokenShop;
