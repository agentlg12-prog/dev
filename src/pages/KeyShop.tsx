import { useEffect } from "react";
import { ShoppingCart, Check, Crown, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useUserKeys } from "@/hooks/useUserKeys";
import { useSubscription } from "@/hooks/useSubscription";
import { useNavigate } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { getLocalCurrency } from "@/lib/currency";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import Header from "@/components/Header";
import logoImg from "@/assets/logo.svg";

const KEY_PACKAGES = [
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

const KeyShop = () => {
  const { user } = useAuth();
  const { balance } = useUserKeys();
  const { isPremium } = useSubscription();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const navigate = useNavigate();
  const { t } = useI18n();
  const { symbol } = getLocalCurrency();
  const basePrice = getBasePrice(symbol);

  const handlePurchase = (amount: number) => {
    if (!user) {
      navigate("/login", { state: { from: `/checkout?pkg=${amount}`, reason: "keys" } });
      return;
    }
    navigate(`/checkout?pkg=${amount}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <PaymentTestModeBanner />
      <Header />
      <main className="max-w-4xl mx-auto px-4 py-4 sm:py-6 lg:h-[calc(100vh-4rem)] lg:flex lg:flex-col lg:justify-center lg:py-4">
        {/* Title */}
        <div className="text-center mb-4 lg:mb-3">
          <h1 className="text-2xl sm:text-3xl lg:text-2xl font-bold text-foreground mb-1">{t("shop.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("shop.subtitle")}</p>
        </div>

        {/* Balance */}
        {user && (
          <Card className="mb-3 lg:mb-3 border-primary/20 bg-accent/30">
            <CardContent className="flex items-center justify-between py-2 px-4">
              <div className="flex items-center gap-2">
                <img src={logoImg} alt="Key" className="w-6 h-6" />
                <div className="leading-tight">
                  <p className="text-xs text-muted-foreground">{t("shop.your_balance")}</p>
                  <p className="text-lg font-bold text-foreground">{balance}</p>
                </div>
              </div>
              <span className="text-xs text-muted-foreground">{t("shop.token_label")}</span>
            </CardContent>
          </Card>
        )}

        {/* Premium banner */}
        <Card
          className={`mb-4 lg:mb-3 cursor-pointer transition-all hover:shadow-lg ${
            isPremium ? "border-primary/40 bg-primary/5" : "border-primary/30 bg-gradient-to-br from-primary/10 to-accent/30"
          }`}
          onClick={() => navigate("/premium")}
        >
          <CardContent className="flex items-center justify-between gap-2 py-3 px-3 sm:px-5 sm:py-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-foreground text-sm sm:text-base flex items-center gap-1.5 flex-wrap">
                  <span className="truncate">{isPremium ? t("premium.active") : t("premium.unlimited")}</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[9px] font-bold uppercase tracking-wide shrink-0">
                    {t("premium.badge")}
                  </span>
                </p>
                {isPremium && (
                  <p className="text-[11px] sm:text-sm text-muted-foreground line-clamp-2 sm:truncate">
                    {t("premium.active_desc")}
                  </p>
                )}
                {!isPremium && (
                  <p className="text-[11px] sm:text-sm text-muted-foreground">{t("premium.price_monthly")}</p>
                )}
              </div>
            </div>
            {isPremium && (
              <Button size="sm" className="rounded-lg gap-1 shrink-0 px-2.5 sm:px-3 text-xs">
                <Sparkles className="w-3.5 h-3.5" />
                {t("premium.manage")}
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Packages */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 lg:gap-4">
          {KEY_PACKAGES.map((pkg) => {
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
                <CardHeader className="pb-1 pt-3 lg:pt-2">
                  <div className="flex justify-center mb-1">
                    <span className="relative inline-flex w-10 h-10 lg:w-9 lg:h-9 items-center justify-center">
                      <span
                        aria-hidden
                        className="absolute inset-0 rounded-full bg-primary/60 animate-key-radar"
                      />
                      <span
                        aria-hidden
                        className="absolute inset-0 rounded-full bg-primary/60 animate-key-radar"
                        style={{ animationDelay: "1.32s" }}
                      />
                      <img
                        src={logoImg}
                        alt="Key"
                        className="relative w-full h-full opacity-80"
                      />
                    </span>
                  </div>
                  <CardTitle className="text-center text-xl lg:text-2xl font-bold">{pkg.amount}</CardTitle>
                  <p className="text-center text-xs text-muted-foreground">{t("shop.tokens")}</p>
                </CardHeader>
                <CardContent className="text-center pb-3 space-y-1.5">
                  {pkg.discount > 0 && (
                    <p className="text-xs text-muted-foreground line-through">
                      {formatPrice(originalPrice, symbol)}
                    </p>
                  )}
                  <p className="text-base lg:text-lg font-bold text-foreground">
                    {formatPrice(price, symbol)}
                  </p>
                  <Button
                    size="sm"
                    className="w-full mt-1.5 rounded-lg text-xs h-8"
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
        <div className="mt-4 lg:mt-3 space-y-1.5">
          {["shop.info1", "shop.info2", "shop.info3"].map((key) => (
            <div key={key} className="flex items-start gap-2 text-xs lg:text-xs text-muted-foreground">
              <Check className="w-3.5 h-3.5 mt-0.5 text-primary flex-shrink-0" />
              <span>{t(key)}</span>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
};

export default KeyShop;
