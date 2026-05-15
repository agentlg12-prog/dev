import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/I18nContext";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

const Login = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, locale } = useI18n();
  const redirectTo = (location.state as any)?.from || "/";
  const reason = (location.state as any)?.reason as string | undefined;
  const subtitle = reason ? t(`login.reason.${reason}`) : t("login.subtitle_default");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [focusSubmit, setFocusSubmit] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const submitBtnRef = useRef<HTMLButtonElement>(null);

  const pwChecks = [
    { key: "len", ok: password.length >= 8, label: t("login.pw_len") },
    { key: "upper", ok: /[A-Z]/.test(password), label: t("login.pw_upper") },
    { key: "lower", ok: /[a-z]/.test(password), label: t("login.pw_lower") },
    { key: "num", ok: /\d/.test(password), label: t("login.pw_num") },
  ];
  const pwValid = pwChecks.every((c) => c.ok);

  useEffect(() => {
    if (user) navigate(redirectTo, { replace: true });
  }, [user, navigate, redirectTo]);

  useEffect(() => {
    if (focusSubmit && submitBtnRef.current) {
      submitBtnRef.current.focus();
      setFocusSubmit(false);
    }
  }, [focusSubmit]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendCooldown]);

  const handleGoogleLogin = async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin + redirectTo,
    });
    if (result.error) console.error("Google login error:", result.error);
  };

  const handleAppleLogin = async () => {
    const result = await lovable.auth.signInWithOAuth("apple", {
      redirect_uri: window.location.origin + redirectTo,
    });
    if (result.error) console.error("Apple login error:", result.error);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    if (mode === "signup" && !pwValid) {
      toast.error(t("login.pw_invalid"));
      return;
    }
    setSubmitting(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}?lang=${locale}`,
            data: { language: locale },
          },
        });
        if (error) throw error;
        setSentEmail(email);
        setResendCooldown(60);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          const msg = (error.message || "").toLowerCase();
          // Supabase non distingue tra "utente inesistente" e "password sbagliata"
          // per motivi di sicurezza: in entrambi i casi proponiamo la registrazione.
          if (msg.includes("invalid login credentials") || msg.includes("invalid_credentials")) {
            setMode("signup");
            setFocusSubmit(true);
            toast.info(t("login.not_registered"));
            return;
          }
          throw error;
        }
      }
    } catch (err: any) {
      toast.error(err?.message || t("login.auth_error"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!sentEmail || resendCooldown > 0) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: sentEmail,
        options: { emailRedirectTo: `${window.location.origin}?lang=${locale}` },
      });
      if (error) throw error;
      toast.success(t("login.email_resent"));
      setResendCooldown(60);
    } catch (err: any) {
      toast.error(err?.message || t("login.auth_error"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-sm text-center">
        <Link to="/" className="inline-block mb-2">
          <h1 className="text-3xl font-bold text-foreground">
            RE-TOKEN<span className="text-primary">.</span>
          </h1>
        </Link>
        <p className="text-muted-foreground mb-8">
          {sentEmail ? t("login.check_email_title") : subtitle}
        </p>

        {sentEmail ? (
          <div className="flex flex-col gap-4 text-left">
            <div className="rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
              <p className="mb-2 text-foreground font-medium">{t("login.check_email_title")}</p>
              <p>
                {t("login.check_email_desc")}{" "}
                <span className="text-foreground font-medium break-all">{sentEmail}</span>
              </p>
            </div>
            <Button
              type="button"
              size="lg"
              variant="outline"
              className="w-full rounded-lg"
              disabled={submitting || resendCooldown > 0}
              onClick={handleResend}
            >
              {resendCooldown > 0
                ? `${t("login.resend_in")} ${resendCooldown}s`
                : t("login.resend_email")}
            </Button>
            <button
              type="button"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => {
                setSentEmail(null);
                setResendCooldown(0);
                setMode("signin");
              }}
            >
              {t("login.back_to_login")}
            </button>
          </div>
        ) : (
        <>
        <form onSubmit={handleEmailSubmit} className="flex flex-col gap-3 text-left mb-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">{t("login.email")}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">{t("login.password")}</Label>
            <Input
              id="password"
              type="password"
              autoComplete="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={mode === "signup" ? 8 : 6}
              required
            />
            {mode === "signup" && (
              <ul className="mt-2 space-y-1">
                {pwChecks.map((c) => (
                  <li
                    key={c.key}
                    className={cn(
                      "flex items-center gap-2 text-xs transition-colors",
                      c.ok ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-4 w-4 items-center justify-center rounded-full border transition-colors",
                        c.ok
                          ? "bg-primary border-primary text-primary-foreground"
                          : "border-border"
                      )}
                    >
                      {c.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3 opacity-40" />}
                    </span>
                    {c.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Button
            ref={submitBtnRef}
            type="submit"
            size="lg"
            className="w-full rounded-lg"
            disabled={submitting || (mode === "signup" && !pwValid)}
          >
            {submitting ? t("login.submitting") : mode === "signup" ? t("login.signup") : t("login.signin")}
          </Button>
          <button
            type="button"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          >
            {mode === "signin"
              ? t("login.no_account")
              : t("login.has_account")}
          </button>
        </form>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-2 text-muted-foreground">{t("login.or")}</span>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <Button
            variant="outline"
            size="lg"
            className="w-full rounded-lg text-base font-medium"
            onClick={handleGoogleLogin}
          >
            <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            {t("login.continue_google")}
          </Button>

          <Button
            variant="outline"
            size="lg"
            className="w-full rounded-lg text-base font-medium"
            onClick={handleAppleLogin}
          >
            <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
            </svg>
            {t("login.continue_apple")}
          </Button>
        </div>
        </>
        )}
      </div>
    </div>
  );
};

export default Login;
