import { Coins, ShoppingCart, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useUserTokens } from "@/hooks/useUserTokens";
import { useNavigate } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { getLocalCurrency } from "@/lib/currency";
import { toast } from "sonner";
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
  const { balance, purchaseTokens } = useUserTokens();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { symbol } = getLocalCurrency();
  const basePrice = getBasePrice(symbol);

  const handlePurchase = (amount: number) => {
    if (!user) {
      navigate("/login");
      return;
    }
    // TODO: integrate real payment — for now, just add tokens
    purchaseTokens.mutate(amount, {
      onSuccess: () => toast.success(t("shop.purchase_success")),
      onError: () => toast.error(t("shop.purchase_error")),
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-4xl mx-auto px-4 py-8">
        {/* Balance */}
        {user && (
          <Card className="mb-8 border-primary/20 bg-accent/30">
            <CardContent className="flex items-center justify-between py-6">
              <div className="flex items-center gap-3">
                <img src={logoImg} alt="Token" className="w-10 h-10" />
                <div>
                  <p className="text-sm text-muted-foreground">{t("shop.your_balance")}</p>
                  <p className="text-3xl font-bold text-foreground">{balance}</p>
                </div>
              </div>
              <span className="text-sm text-muted-foreground">{t("shop.token_label")}</span>
            </CardContent>
          </Card>
        )}

        {/* Title */}
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">{t("shop.title")}</h1>
          <p className="text-muted-foreground">{t("shop.subtitle")}</p>
        </div>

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
                    disabled={purchaseTokens.isPending}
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
