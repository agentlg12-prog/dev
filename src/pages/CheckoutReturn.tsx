import { useSearchParams, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import Header from "@/components/Header";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";

export default function CheckoutReturn() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session_id");
  const navigate = useNavigate();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  useEffect(() => {
    if (sessionId && user) {
      queryClient.invalidateQueries({ queryKey: ["user-tokens", user.id] });
    }
  }, [sessionId, user, queryClient]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-lg mx-auto px-4 py-16 text-center">
        {sessionId ? (
          <div className="space-y-6">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
              <Check className="w-8 h-8 text-primary" />
            </div>
            <h1 className="text-2xl font-bold text-foreground">{t("checkout.success_title")}</h1>
            <p className="text-muted-foreground">{t("checkout.success_desc")}</p>
            <div className="flex gap-3 justify-center">
              <Button onClick={() => navigate("/tokens")}>{t("checkout.back_shop")}</Button>
              <Button variant="outline" onClick={() => navigate("/")}>{t("checkout.explore")}</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-foreground">{t("checkout.no_session")}</h1>
            <Button onClick={() => navigate("/tokens")}>{t("checkout.back_shop")}</Button>
          </div>
        )}
      </main>
    </div>
  );
}
