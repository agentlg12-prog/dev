import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/I18nContext";
import { isNativeAuth, nativeRedirectUrl, nativeSignInWithGoogle } from "@/lib/nativeAuth";

const Login = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, locale } = useI18n();
  const redirectTo = (location.state as any)?.from || "/";
  const reason = (location.state as any)?.reason as string | undefined;
  const subtitle = reason ? t(`login.reason.${reason}`) : t("login.subtitle_default");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  // P0-2: explicit acceptance of Terms + Privacy before creating an account.
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    if (user) navigate(redirectTo, { replace: true });
  }, [user, navigate, redirectTo]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendCooldown]);

  // Where the magic link sends the user back after they click it. On the native
  // app this is a custom-scheme deep link so the session lands in the WebView
  // instead of the system browser (BUG-14).
  const buildRedirectUrl = () => {
    if (isNativeAuth()) return nativeRedirectUrl(locale);
    const url = new URL(window.location.origin + (redirectTo || "/"));
    url.searchParams.set("lang", locale);
    return url.toString();
  };

  // Passwordless sign-in / sign-up: sends a magic link via email.
  // shouldCreateUser defaults to true, so new users are created on first link.
  const sendMagicLink = async (targetEmail: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      email: targetEmail,
      options: { emailRedirectTo: buildRedirectUrl(), data: { language: locale } },
    });
    if (error) throw error;
  };

  const handleGoogleLogin = async () => {
    if (!accepted) {
      toast.error(t("login.accept_required"));
      return;
    }
    // Native: Google blocks OAuth inside a WebView, so launch the system
    // browser and finish via the deep-link callback (BUG-14).
    if (isNativeAuth()) {
      const ok = await nativeSignInWithGoogle(locale);
      if (!ok) toast.error(t("login.auth_error"));
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + redirectTo },
    });
    if (error) console.error("Google login error:", error);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    if (!accepted) {
      toast.error(t("login.accept_required"));
      return;
    }
    setSubmitting(true);
    try {
      await sendMagicLink(email);
      setSentEmail(email);
      setResendCooldown(60);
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
      await sendMagicLink(sentEmail);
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
            RE-KEY<span className="text-primary">.</span>
          </h1>
        </Link>
        <p className="text-muted-foreground mb-8">
          {sentEmail ? t("login.check_email_title") : subtitle}
        </p>

        <div className="panel-bump-static p-5 sm:p-6">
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
              }}
            >
              {t("login.back_to_login")}
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start gap-2 text-left mb-4">
              <Checkbox
                id="accept-terms"
                checked={accepted}
                onCheckedChange={(v) => setAccepted(v === true)}
                className="mt-0.5"
              />
              <Label htmlFor="accept-terms" className="text-xs text-muted-foreground font-normal leading-relaxed">
                {t("login.accept_pre")}{" "}
                <Link to="/terms" className="underline hover:text-foreground">{t("login.accept_terms")}</Link>{" "}
                {t("login.accept_and")}{" "}
                <Link to="/privacy" className="underline hover:text-foreground">{t("login.accept_privacy")}</Link>.
              </Label>
            </div>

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
              <Button
                type="submit"
                size="lg"
                className="w-full rounded-lg"
                disabled={submitting || !email || !accepted}
              >
                {submitting ? t("login.submitting") : t("login.signin")}
              </Button>
            </form>

            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground">{t("login.or")}</span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <Button
                variant="outline"
                size="lg"
                className="w-full rounded-lg text-base font-medium"
                onClick={handleGoogleLogin}
                disabled={!accepted}
              >
                <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                {t("login.continue_google")}
              </Button>

              {/* Facebook & Apple sign-in are hidden until their providers are
                  configured. Facebook: create a Meta app, then enable the
                  facebook provider in Supabase Auth + restore a button calling
                  handleFacebookLogin (use icon path + login.continue_facebook).
                  Apple: needs the paid Apple Developer Program (also required for
                  the iOS App Store; App Store rule 4.8 forces Sign-in-with-Apple
                  if any third-party social login ships on iOS). */}
            </div>
          </>
        )}
        </div>
      </div>
    </div>
  );
};

export default Login;
