import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { supabase } from "@/integrations/supabase/client";

/**
 * Native deep-link auth bridge (BUG-14).
 *
 * On the native Capacitor app the magic-link email and Google OAuth open the
 * *system* browser, so the session never lands back in the WebView. We fix this
 * with a custom URL scheme deep link: Supabase redirects to
 * `app.re_key.exchange://auth-callback`, the OS hands that URL to the app via
 * `App.addListener('appUrlOpen', …)`, and we complete the sign-in here.
 *
 * We deliberately use a **custom scheme** (not Universal/App Links): it needs no
 * Apple Developer account and no signed keystore fingerprint — both of which are
 * still blocked. The `.well-known` template files in `public/.well-known/` are
 * the migration path to Universal/App Links once signing is in place.
 *
 * No-op on web (the existing `detectSessionInUrl` flow handles the browser).
 */

/** Custom URL scheme registered in AndroidManifest.xml + Info.plist. */
export const AUTH_CALLBACK_URL = "app.re_key.exchange://auth-callback";

export const isNativeAuth = () => Capacitor.isNativePlatform();

/**
 * The redirect URL to hand to `signInWithOtp({ emailRedirectTo })` /
 * `signInWithOAuth({ redirectTo })`. On native it's the deep link; on web it's
 * the normal http(s) URL the caller already builds.
 */
export function nativeRedirectUrl(lang?: string): string {
  const url = new URL(AUTH_CALLBACK_URL);
  if (lang) url.searchParams.set("lang", lang);
  return url.toString();
}

/**
 * Pull the auth params out of a deep-link URL. Supabase returns either the
 * implicit-flow tokens in the fragment (`#access_token=…&refresh_token=…`) or,
 * under PKCE, an authorization `?code=…` in the query. We support both.
 */
function parseAuthParams(rawUrl: string): {
  code?: string;
  accessToken?: string;
  refreshToken?: string;
  error?: string;
} {
  let hash = "";
  let query = "";
  const hashIdx = rawUrl.indexOf("#");
  if (hashIdx >= 0) hash = rawUrl.slice(hashIdx + 1);
  const queryIdx = rawUrl.indexOf("?");
  if (queryIdx >= 0) {
    const end = hashIdx >= 0 && hashIdx > queryIdx ? hashIdx : rawUrl.length;
    query = rawUrl.slice(queryIdx + 1, end);
  }
  const frag = new URLSearchParams(hash);
  const search = new URLSearchParams(query);

  const error = frag.get("error_description") || frag.get("error") ||
    search.get("error_description") || search.get("error") || undefined;

  return {
    code: search.get("code") || undefined,
    accessToken: frag.get("access_token") || undefined,
    refreshToken: frag.get("refresh_token") || undefined,
    error: error ?? undefined,
  };
}

/** True when the incoming deep link is our auth callback. */
function isAuthCallback(url: string): boolean {
  return url.startsWith(AUTH_CALLBACK_URL) || url.includes("auth-callback");
}

let initialized = false;

/**
 * Register the deep-link handler once at app startup. Idempotent + no-op on web.
 * On success the resulting `onAuthStateChange` lets AuthContext (and the Login
 * redirect effect) react — we don't navigate imperatively here.
 */
export function initNativeAuth(): void {
  if (initialized || !isNativeAuth()) return;
  initialized = true;

  App.addListener("appUrlOpen", async ({ url }) => {
    if (!url || !isAuthCallback(url)) return;

    // We came back from the system/in-app browser — close it.
    try {
      await Browser.close();
    } catch {
      /* no browser open / already closed */
    }

    const { code, accessToken, refreshToken, error } = parseAuthParams(url);

    if (error) {
      console.error("Native auth callback error:", error);
      return;
    }

    try {
      if (accessToken && refreshToken) {
        // Implicit flow (the default in supabase-js, same as web here).
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
      } else if (code) {
        // PKCE flow — verifier is in localStorage from the same client instance.
        await supabase.auth.exchangeCodeForSession(code);
      } else {
        console.warn("Native auth callback had no tokens or code:", url);
      }
    } catch (e) {
      console.error("Native auth callback failed to set session:", e);
    }
  });
}

/**
 * Google OAuth on native: Google blocks `signInWithOAuth` inside an embedded
 * WebView (`disallowed_useragent`), so we launch it in the system browser
 * (Custom Tabs / ASWebAuthenticationSession via the Browser plugin) and let the
 * deep-link callback finish the job. Returns false if it could not start.
 */
export async function nativeSignInWithGoogle(lang?: string): Promise<boolean> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: nativeRedirectUrl(lang),
      skipBrowserRedirect: true,
    },
  });
  if (error || !data?.url) {
    console.error("Native Google OAuth failed to start:", error);
    return false;
  }
  await Browser.open({ url: data.url });
  return true;
}
