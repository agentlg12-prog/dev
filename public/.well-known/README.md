# `.well-known` — Universal Links (iOS) / App Links (Android)

These two files are the **migration path** from the custom URL scheme
(`app.re_key.exchange://auth-callback`, working today, see BUG-14) to verified
Universal/App Links. They are served from the site root:

- `https://rekey.city/.well-known/apple-app-site-association`
- `https://rekey.city/.well-known/assetlinks.json`

Vite copies `public/` to `dist/` verbatim, so they ship with the normal deploy.

> ⚠️ **Both contain placeholders and are NOT active yet.** They are blocked on
> the same external prerequisites as native release signing:
> - iOS: an **Apple Developer** Team ID (`__APPLE_TEAM_ID__`).
> - Android: the **SHA-256 fingerprint of the signing keystore**
>   (`__ANDROID_SHA256_CERT_FINGERPRINT__`) — `assembleDebug` builds today are
>   unsigned, so there's no stable fingerprint to pin.
>
> Until then native auth uses the custom URL scheme, which needs neither.

## To activate (after signing is set up)

1. **iOS** — fill `__APPLE_TEAM_ID__` in `apple-app-site-association`, then in
   Xcode add the **Associated Domains** capability with
   `applinks:rekey.city`.
2. **Android** — fill `__ANDROID_SHA256_CERT_FINGERPRINT__` in `assetlinks.json`
   (get it via `keytool -list -v -keystore <release.keystore>`), then add an
   `android:autoVerify="true"` https intent-filter for `rekey.city` on
   `MainActivity` in `AndroidManifest.xml`.
3. Point `AUTH_CALLBACK_URL` in `src/lib/nativeAuth.ts` to
   `https://rekey.city/auth-callback` (and update `signInWith*` redirects).

`apple-app-site-association` **must be served with `Content-Type:
application/json` and no extension** — verify the Cloudflare Worker returns it
correctly after deploy.
