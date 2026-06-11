# RE-KEY — Bug tracking & deep audit plan

**Last updated:** 2026-06-05
**Scope so far:** focused audit of critical paths (payments, auth, key economy, moderation) + recently migrated code. NOT yet an exhaustive line-by-line review — the deep audit plan (Part 2) tracks the remaining areas to sweep systematically.

Legend: 🔴 high · 🟠 medium · 🟡 low · Status: ☐ open · ☑ fixed · ⏳ in progress · ❓ to verify

---

## Part 1 — Bugs found

### 🔴 HIGH

#### BUG-1 — Payments webhook: double-credit + lost credits ☑ FIXED (2026-06-05)
> Fix: migration `20260605120000_stripe_webhook_idempotency.sql` adds `stripe_processed_events` + `credit_keys_for_stripe_event(event_id,user,amount)` (dedup + credit in one tx). Webhook now passes `event.id`, skips duplicates, and **throws on DB error** so Stripe retries (subscription handlers too). Deployed.
- **File:** `supabase/functions/payments-webhook/index.ts` (`handleCheckoutCompleted`, ~L47–75)
- **Problem A — no idempotency:** `add_user_keys` → `add_user_tokens` is atomic but NOT idempotent (`balance = balance + amount`). Stripe delivers events at-least-once, so a duplicate `checkout.session.completed` credits keys twice.
- **Problem B — 200 on failure:** if `add_user_keys` returns `rpcError`, it's only logged and the handler still returns `200 {received:true}` → Stripe won't retry → user paid, no keys. Same pattern in `handleSubscriptionUpsert`/`handleSubscriptionDeleted` (subscription state lost silently).
- **Fix:** (a) persist processed Stripe `event.id`s in a table; early-return on duplicates. (b) throw / return non-2xx when the DB write fails so Stripe retries (made safe by the idempotency from (a)).

#### BUG-10 — confirm_pickup: authorization bypass ☑ FIXED (2026-06-05)
- **File:** `supabase/functions`… RPC `public.confirm_pickup` (redefined in `20260601100000_publisher_reward.sql`)
- The redefinition **dropped the `auth.uid()` guard** that `claim_item`/`cancel_claim` have. Being SECURITY DEFINER + granted to authenticated, any logged-in user could confirm ANY pending pickup by passing the real `claimer_id` as `p_user_id` (the only check, `p_user_id != claimer_id`, is caller-controlled). Lets a third party force-complete others' negotiations, clear queues, and trigger owner rewards.
- **Fix:** migration `20260605130000_fix_confirm_pickup_authz.sql` restores `if auth.uid() is null or auth.uid() is distinct from p_user_id then raise 'unauthorized'`. Applied.

### 🟠 MEDIUM

#### BUG-11 — Cancelling a queued Premium claim doesn't refund the daily unlock ☑ OBSOLETE (queue feature removed 2026-06-05)
> The whole "queue" (mettersi in coda) feature was removed on user request (migration `20260605140000_remove_queue_feature.sql` + frontend). No queued claims can exist anymore, so this is moot.
- **File:** RPC `claim_item` (sets `premium_last_unlock_at = now()` when a subscriber **queues**) + `cancel_claim` (queued branch doesn't reset it)
- A Premium user who joins a queue consumes their once-daily free unlock; if they then leave the queue (`cancel_claim` queued branch), the unlock is NOT restored → they lose the day's unlock for nothing.
- **Fix:** in `cancel_claim` queued branch, reset `premium_last_unlock_at` to NULL if it was set by this queue join (or don't consume the daily unlock on queue, only on actual unlock/promotion).

#### BUG-12 — Sensitive profile columns readable by all authenticated users (privacy leak) ☐ [Area D]
- **File:** `20260601073146_…sql` L238–269 (user_profiles grants/RLS)
- `GRANT SELECT (banned_at, banned_by, banned_reason, premium_last_unlock_at) … TO authenticated` is table-wide, and the RLS policy "Public profile columns are viewable" is `USING (true)` → any authenticated user can read **any** user's ban reason / last-unlock time. The intended owner/admin-only scoping doesn't hold (RLS gates rows, not columns; the public policy passes all rows).
- **Fix:** revoke those column grants from `authenticated`; expose owner/admin access via a SECURITY DEFINER function or a separate restricted view. Tackle in Area D.

### 🟠 MEDIUM

#### BUG-2 — CheckoutReturn: race + subscription not refreshed ☐
- **File:** `src/pages/CheckoutReturn.tsx:18–22`
- Invalidates only `["user-keys", user.id]`; crediting happens via async webhook, so the balance shown is often stale (no polling). Premium purchases never invalidate `["subscription", user.id]`.
- **Fix:** poll/refetch with retries (e.g. invalidate every 2s for ~10s) and also invalidate the `subscription` query.

#### BUG-3 — delete-account doesn't cancel Stripe subscription ☑ FIXED (2026-06-05)
> Fix: delete-account now looks up the user's active/trialing/past_due subscriptions and cancels each via `stripe.subscriptions.cancel()` (per-environment) before `deleteUser`. Stripe failures are logged but don't block deletion. Deployed.
- **File:** `supabase/functions/delete-account/index.ts:37`
- Deletes the auth user but not the active Stripe subscription → user keeps being billed after deleting the account.
- **Fix:** look up `stripe_customer_id` and cancel subscription(s) (or delete the customer) before `deleteUser`.

#### BUG-4 — create-checkout: Premium subscribable twice ☑ FIXED (2026-06-05)
> Fix: create-checkout now returns 409 `already_subscribed` if the user has an active/trialing subscription (still within period) for that environment, before creating a new subscription session. Deployed. (Stable customer reuse for re-subscription after expiry left as a minor follow-up.)
- **File:** `supabase/functions/create-checkout/index.ts` (subscription branch)
- No check for an existing active subscription, and no stable Stripe customer reuse → a user can subscribe twice (double billing, duplicate customers).
- **Fix:** check `subscriptions` for an active sub before creating a subscription session; reuse a stable per-user Stripe customer.

#### BUG-5 — Chat + Q&A content filters were client-only ☑ FIXED (2026-06-05)
> New `submit-content` edge function (service role) runs the SAME filters (`_shared/text-filters.ts`, verbatim copy) + re-implements participant/owner authz. Direct INSERT/UPDATE policies on messages & item_questions dropped; claim's initial auto-message moved into claim_item. Frontend hooks reroute through it. Per-surface: message=inappropriate; question=contact+inappropriate+spam; answer=contact+inappropriate. Original (now-resolved) description below.

#### BUG-5 (orig) — Chat filters (contacts/spam/inappropriate) are client-only
- **Files:** `src/lib/{contactFilter,spamFilter,inappropriateFilter}.ts` + message insert in `src/hooks/useItemClaim.ts:122`
- Messages are inserted directly via `supabase.from("messages").insert(...)`; filters run only in the browser → bypassable via direct API calls (share contacts / banned content).
- **Fix:** enforce filtering server-side (DB `BEFORE INSERT` trigger or a send-message edge function).

### 🟡 LOW

#### BUG-6 — Beta password extractable from bundle ☐ (known/by-design)
- `src/components/BetaGate.tsx:5,27` — `VITE_BETA_PASSWORD` is bundled into client JS; comparison is client-side. Not real access control. OK as a soft gate; don't protect sensitive data with it.

#### BUG-7 — Edit-mode moderation skipped existing images ☑ FIXED (2026-06-05)
- Confirmed by test: Gemini's OpenAI-compat endpoint returns `400 "Cannot fetch content from the provided URL"` — it does NOT fetch remote URLs, and `moderate-item` only forwarded `data:` images, so existing already-uploaded photos (edit mode) went un-moderated. Fix: `moderate-item` now fetches http(s) image URLs server-side and inlines them as base64 before sending to Gemini. Deployed.

#### BUG-25 — Item moderation was client-side only (direct insert bypassed it) ☑ FIXED (2026-06-05)
> New `publish-item` edge function (service role) moderates via moderate-item (which now inlines image URLs, BUG-7) THEN writes the item. Direct items INSERT/UPDATE policies dropped (owner DELETE + status-change RPCs kept). PublishItem uploads images then calls publish-item; on block it cleans up the uploaded images + offers appeal. Original description below.

#### BUG-25 (orig) — Item moderation is client-side only (direct insert bypasses it)
- `PublishItem` calls `moderate-item` then inserts the item, but the `items` INSERT RLS policy doesn't require a passing moderation decision. A user can `supabase.from('items').insert(...)` directly (or invoke moderate-item, ignore the result, and insert anyway) → publish prohibited content unmoderated. Fix (product/architecture): route publish through an edge function that moderates THEN inserts (or insert as `status='pending_review'` and approve server-side). Not a one-line change.

#### BUG-9 — Subscription period read from wrong place (Premium forever) ☑ FIXED (2026-06-05)
- **File:** `supabase/functions/payments-webhook/index.ts` (`handleSubscriptionUpsert`)
- Read `current_period_start/end` only from the subscription object. Recent Stripe API versions put these on the subscription **item**; if null, `useSubscription` treats the sub as valid forever (`!current_period_end` → active). Fix: fallback to `item.current_period_*`. Deployed.

#### BUG-30 — Cron jobs notturni che crashano in produzione ☑ FIXED (2026-06-11, ⏳ da deployare) 🔴/🟠
> Fix in `supabase/migrations/20260613000001_fix_retention_and_cron_alerting.sql`, validato col simulatore. **Scoperto anche un 2° bug latente** in `check_cron_failures` (`body := …::text` verso `net.http_post` che vuole `jsonb`, mai colpito perché la funzione crashava prima sul `json_agg`) → ora `::jsonb`.
> Trovati dal **simulatore di piattaforma** (`sim/`, vedi `sim/README.md`), che esegue i veri `pg_cron` job mentre l'orologio avanza, con `cron.job_run_details` che riproduce **fedelmente** le colonne reali di pg_cron. Tre job falliscono ad **ogni** esecuzione. Dettagli operativi + fix in [`TODO.md` §8 e §13](../TODO.md).
- 🔴 **`check_cron_failures()`** legge `jrd.job_name` e `jrd.error` da `cron.job_run_details`, colonne **inesistenti** in pg_cron (sono `jobid` → join a `cron.job`, e `return_message`). Crasha alle 6:00 → **l'alerting dei fallimenti cron non parte mai** (il guardiano dei cron è esso stesso un cron che fallisce). Fix: `join cron.job using (jobid)`, usare `j.jobname` + `jrd.return_message`.
- 🟠 **`purge_old_moderation_decisions()`** usa `decided_at` ma la colonna è `created_at` → `retention-moderation` (4:30) crasha; le decisioni di moderazione non vengono mai purgate.
- 🟠 **`purge_email_queue()`** cancella da `transactional_emails`/`auth_emails` come relazioni dirette, inesistenti con pgmq → `retention-email-queue` (4:30) crasha (impatto limitato finché le code email restano dormienti).

#### BUG-31 — Refund/chargeback Stripe non revoca mai le chiavi ☑ FIXED (2026-06-11, ⏳ da deployare) 🟠
> Fix in `supabase/migrations/20260613000002_refund_key_ledger.sql`: ledger `key_credits` popolato da `credit_keys_for_stripe_event`, letto/stornato da `revoke_keys_for_charge_event` (saldo clamp a 0, niente scrittura su `token_burns`, idempotente). Validato col simulatore (credit→10, refund→0, doppio dispute→0).
> Trovato dal simulatore eseguendo il path di chargeback reale.
- **File:** `revoke_keys_for_charge_event` (`20260612000004_refund_handler.sql`) + `add_user_tokens`/`add_user_keys`.
- La funzione interroga `user_tokens.amount`, `user_tokens.stripe_event_id`, `user_tokens.metadata`: **nessuna esiste** (`user_tokens` = id, user_id, balance, created_at, updated_at). Va in errore `column "amount" does not exist`. Inoltre `add_user_keys/tokens` **ignorano `p_metadata`**, quindi `stripe_charge_id` non viene mai persistito → anche correggendo le SELECT non ci sarebbe nulla da cui revocare. Effetto: un chargeback/dispute non toglie mai le chiavi accreditate.
- **Fix suggerito:** introdurre un ledger (`key_credits`: user_id, amount, stripe_charge_id, stripe_event_id, created_at) popolato da `credit_keys_for_stripe_event`; `revoke_keys_for_charge_event` legge/storna da lì.

#### BUG-32 — Catena migration non rigiocabile da zero (drift prod/repo) ☐ OPEN (sim 2026-06-10) 🟠
> Il simulatore applica tutte le 92 migration su un DB pulito; 3 falliscono per firme di funzione errate in GRANT/REVOKE/COMMENT (workaround documentati in `sim/src/compat.ts`). Significa che un nuovo ambiente **non** è ricreabile dalle sole migration. Dettagli e fix in [`TODO.md` §13](../TODO.md).

#### BUG-8 — Cosmetic / minor ☑ FIXED (2026-06-05)
- ✅ `geocode-search` User-Agent updated `lovable.app` → `RE-KEY/1.0 (+https://rekey.city)`.
- ✅ **`useItemClaim` `premium_daily_limit_reached` was genuinely mis-handled**: `onError` early-returned on the **exact** match, which *shadowed* the `.includes()` branch below → that branch was dead AND the server-side/race rejection was swallowed silently (no toast/refresh). Unified: removed the duplicate inline pre-check toast and let `onError` handle both the client pre-check and the server raise (single toast + `refreshPremiumDaily`).
- ✅ **Direct browser→Nominatim calls — found 5 (audit listed 1), all rerouted** through `geocode-search`: added a **reverse mode** (server-side Nominatim, proper User-Agent) and switched `Index.tsx` + `PublishItem.tsx` + `useDefaultUrbanArea.ts` (reverse) to it; `ItemsMap.tsx` ×2 (forward) now use the existing Photon forward (GeoJSON parsing adapted). No `nominatim.openstreetmap.org` left in `src/`. Live-tested reverse+forward, build ✓ tsc ✓ tests ✓, deployed.

---

## Part 2 — Deep audit plan (by area)

Each area is a checklist to sweep systematically. We tackle one area at a time; findings get appended to Part 1.

### A. Payments & Stripe ☑ DONE (BUG-1,3,4,9 fixed; 2026-06-05)
- [x] Webhook idempotency + retry semantics (BUG-1) ☑
- [x] All Stripe events handled vs. enabled events match — webhook handles checkout.session.completed + customer.subscription.created/updated/deleted; the new webhook endpoint enables exactly those ✓
- [x] Subscription lifecycle: status/cancel_at_period_end/period handled; period now reads item-level fallback (BUG-9) ☑
- [x] `environment` threaded end-to-end (pk prefix → functions → DB rows → webhook `?env=` → portal) ✓
- [x] create-checkout: priceId regex validated, server-authoritative tokenAmount ✓, duplicate-sub guard (BUG-4) ☑
- [x] delete-account cancels Stripe sub (BUG-3) ☑
- [ ] ❓ Refunds/chargebacks: NOT handled — refunded purchase keeps its keys. Design decision; could add a `charge.refunded` handler to revoke. (Deferred.)
- [x] return_url: low risk (Stripe validates URL; user's own session). Acceptable.
- [ ] Live-mode parity (sk_live/pk_live + live prices + live webhook) — deferred until go-live.

**Verified:** RPC `credit_keys_for_stripe_event` exists & is service_role-only (anon → 42501 permission denied). Migration applied. All 3 changed functions deployed.

### B. Key economy & claims ☑ DONE (BUG-10 fixed; BUG-11 open; 2026-06-05)
- [x] `claim_item`: atomic key deduction via `SELECT ... FOR UPDATE` row lock → no double-spend/race ✓; has `auth.uid()` guard ✓
- [x] Queue logic: `promote_next_claim` (premium-first then FIFO; recharges token for non-sub promotion) + `expire_pending_claims` (refunds key, clears queue) — correct. Note: queue is **premium-only** (non-subscribers get `item_already_claimed`). On owner-no-response, expire clears the queue instead of promoting — design choice.
- [x] `cancel_claim`: refunds key (non-premium) ✓; claim→cancel loop yields no net key gain (refund = original spend) ✓; has `auth.uid()` guard ✓
- [x] `confirm_pickup`: **was missing auth guard (BUG-10, FIXED)**; state machine OK
- [x] Premium daily unlock: **server-enforced** in `claim_item` via `premium_last_unlock_at` date check (Europe/Rome) — NOT client-bypassable ✓. BUT consumed on queue-join without refund on leave (BUG-11).
- [x] Publisher reward (1 key / 3 completed pickups): bounded by token_burns; documented deflationary math (worst case 83% < 100%). Farming costs the claimer a key each pickup. Low risk ✓
- [x] Negative balance guard: `balance < 1` check before decrement ✓ (no negative possible)

### C. Auth & sessions ☑ DONE (deep re-check 2026-06-05 — BUG-13 fixed; BUG-14 fixed 2026-06-11)
- [x] Magic link + Google web flow: works (signInWithOtp / native OAuth; session via AuthContext detectSessionInUrl) ✓
- [x] **OAuth/magic-link on native Capacitor app: FIXED (BUG-14, 2026-06-11)** — was: no `App.addListener('appUrlOpen')` / deep-link handler, so OAuth/magic-link opened the web URL and never landed the session in the native app. Fix: custom URL scheme `app.re_key.exchange://auth-callback` + `src/lib/nativeAuth.ts` (appUrlOpen → `setSession`/`exchangeCodeForSession`, in-app Browser for Google), scheme registered in AndroidManifest + Info.plist, `@capacitor/app`+`@capacitor/browser` added. Web unaffected. Residual: add the deep link to Supabase Auth redirect allowlist; device test gated on release signing. See TODO §3. 🟠
- [x] `mailer_autoconfirm = false` ✓ (email confirmation required)
- [x] Session persistence/refresh: AuthContext uses onAuthStateChange + getSession with INITIAL_SESSION-null guard ✓
- [x] Protected routes: AdminLayout gates client-side; **server-side is the real gate** (RLS + admin RPCs) ✓
- [x] **Admin authorization: SOLID** ✓ — all admin RPCs (`get_admin_*`, `set_user_admin_role`, `admin_set_user_ban`) are SECURITY DEFINER and start with `IF NOT has_role(auth.uid(),'admin') THEN RAISE 'unauthorized'`. `user_roles` RLS ("Admins manage roles") blocks self-promotion. `set_user_admin_role` blocks removing own admin; `admin_set_user_ban` blocks self-ban. No privilege escalation found.
- [x] **Ban enforcement:** RLS `NOT is_banned()` on items/claims/messages INSERT ✓ — BUT `claim_item` (SECURITY DEFINER) bypassed it → **BUG-13 (banned users could still claim)**, FIXED via `20260605150000_enforce_ban_in_claim_item.sql` (explicit is_banned check) ☑
- [x] delete-account: Stripe cancel (BUG-3 ✓). Data orphan cleanup on user delete → defer to Area M.

#### BUG-13 — claim_item bypassed ban enforcement ☑ FIXED (2026-06-05)
#### BUG-14 — Native (Capacitor) OAuth + magic-link don't complete (no deep-link handler) ☐ (mobile-only, pre-release)

### 🔴 HIGH / CRITICAL (Area D, found 2026-06-05)

#### BUG-18 — Key-minting RPCs callable by users (unlimited free keys) ☑ FIXED 🔴 CRITICAL
- `add_user_keys(uuid,int)` had EXECUTE granted to `authenticated`; `add_user_tokens(uuid,int)` to **PUBLIC (incl. anon)**. Any user could `rpc('add_user_keys',{p_user_id:self,p_amount:999999})` and mint unlimited keys. Fix: `20260605180000_lock_key_minting_rpcs.sql` revokes EXECUTE from public/anon/authenticated (service_role only; internal SECURITY DEFINER callers run as postgres). Verified.

#### BUG-15 — user_profiles writable on any column (self-unban / point inflation) ☑ FIXED 🔴 HIGH
- See `20260605160000_lock_user_profiles_columns.sql`. Column-restricted INSERT/UPDATE to display_name/country/avatar_url/urban_area_id.

#### BUG-16 — claims directly insertable (free unlocks, bypass claim_item) ☑ FIXED 🔴 HIGH
- The claims INSERT policy let users `insert into claims` directly (free unlock, no key charged, arbitrary status). Owner UPDATE policy had no WITH CHECK. Fix: `20260605170000_claims_writes_via_rpc_only.sql` drops both — claim writes go only through SECURITY DEFINER RPCs.

#### BUG-12 — sensitive profile columns readable by all authenticated ☑ FIXED (see 20260605160000)
#### BUG-17 — add_user_tokens SECURITY DEFINER without search_path ☑ FIXED (search_path pinned)

#### BUG-19 — device_tokens UPDATE lacked WITH CHECK → push-notification hijack ☑ FIXED (2026-06-05 re-check)
#### BUG-20 — notifications UPDATE lacked WITH CHECK → phishing-notification injection into a victim's feed ☑ FIXED
#### BUG-21 — items UPDATE lacked WITH CHECK → reassign user_id to dump items/abuse onto a victim ☑ FIXED
> `20260605190000_add_with_check_to_update_policies.sql` adds `WITH CHECK (auth.uid()=user_id)` to device_tokens/notifications/items UPDATE (+ item_questions ownership check). Without WITH CHECK, a user could change their own row's owner column to escape ownership.

#### BUG-22a — exact item coordinates exposed publicly ☑ FIXED (2026-06-05) 🟠 (privacy/safety)
- `items.latitude/longitude` exposed each item's **exact** location (often the owner's home) to anyone, incl. anonymous scrapers, via the public items SELECT.
- **Fix (per user direction — stable 300–500 m random offset):** `20260605270000_fuzz_item_coordinates.sql`. `items.latitude/longitude` now hold a **fuzzed** point (random bearing, distance uniform in [300,500] m, generated **once and persisted** so averaging many reads can't recover the truth). Exact coords moved to a new **`item_locations`** table (RLS, **service-role only** — 0 anon/auth policies). `set_item_location()` (service_role) stores exact + writes the fuzzed point and re-fuzzes only when the exact coords change (stable marker across no-op edits). `get_item_exact_location()` lets the **owner** read their own exact coords for edit-mode prefill (so re-saving doesn't drift the marker). `publish-item` calls `set_item_location`; PublishItem edit-load prefills via the RPC. The **map markers + distance filter read `items.latitude/longitude`** → automatically offset, **no read-path change** (item coords drive only map/distance; items have no `urban_area_id`, so zero economy/leaderboard impact). Verified: 2000 fuzz samples all in [300,500] m (avg 399). Build ✓, tsc ✓, deployed.
- Note: `items.address` stores a **coarse** label (neighbourhood/city, set by the publish flow), not the street — so it doesn't re-leak the exact point.

#### BUG-22b — items readable at ANY status ☑ FIXED (2026-06-05) 🟠 (privacy)
- The `items` SELECT policy `USING (true)` exposed **every status** (withdrawn, pickup_failed, claimed…) to anyone incl. anon.
- **Fix:** `20260605280000_restrict_items_select_by_status.sql` replaces it with 4 OR'd SELECT policies: **public** sees only `available`/`in_negotiation`; **owners** see all their own; **claimers** see items they have a claim on (via `user_has_claim_on_item()` — a SECURITY DEFINER check that bypasses RLS to avoid an items↔claims policy recursion, since the claims "item owners" policy already subqueries items); **admins** see all.
- **Verified via rolled-back RLS test** (real user JWTs): anon → `available` only; claimer → `available,claimed`; owner → `available,claimed,withdrawn`. No recursion. Behaviour changes (all intended/privacy-positive): a public profile now shows only a user's active items to *others* (owner still sees all their own); favourites hide items no longer active unless owned/claimed.

### D. RLS & database security ☑ DONE — 3rd DEEP RE-CHECK (2026-06-05)
Third pass: **views** — key_burns/monthly_winners_keys/user_keys all `security_invoker=true` → respect underlying RLS, no bypass ✓. **Email tables** (email_send_log/suppressed_emails/email_unsubscribe_tokens/email_send_state) SELECT = service_role only → no email-address leak ✓. **No SECURITY DEFINER function selects email from auth.users** (no PII leak via leaderboard/profile fns) ✓. New finding: BUG-22 (items public-read scope + exact coordinates — privacy, product decision).
Second pass swept **all** write policies (INSERT/UPDATE/DELETE) across every public table. Additional fixes: BUG-19/20/21 (UPDATE policies missing WITH CHECK). Verified safe: point_events & monthly_winners (SELECT-only policies → writes RLS-denied despite table grant); call_signals/call_blocks INSERT (scoped to claim participants, can't inject into others' calls); item_questions/moderation_appeals/item_watchers INSERT (scoped to self + ban check). Remaining low/noted: moderation_appeals INSERT doesn't verify the decision belongs to the appellant (appeal spam, low); duplicate item_watchers policy (harmless); authenticated holds an unused INSERT/UPDATE table-grant on point_events (RLS blocks it — defense-in-depth only).
**Authoritative check via pg_policies/Management API.** All public tables have RLS enabled; `stripe_processed_events`/`token_burns` have 0 policies = service-role only (correct). Verified safe: user_tokens (SELECT-own only, no user write), subscriptions (service_role write), user_roles (admin write), notifications (service_role insert), messages/item_likes (own + ban check). Storage: avatars fully folder-scoped; item-images upload not folder-restricted (low — storage abuse only). Fixed: BUG-12/15/16/17/18. Low/noted (not fixed): items UPDATE has no WITH CHECK (owner can edit own item freely — low); moderation_decisions self-UPDATE (logs only, client-side enforcement — low); promote_next_claim + cron fns (expire_pending_claims/send_pickup_reminders) executable by anon/auth (maintenance/no-op — low; left to avoid breaking pg_cron).
- [ ] Per-table RLS: items, claims, messages, user_tokens, subscriptions, profiles, moderation_decisions, notifications, device_tokens, urban_areas, appeals
- [ ] Can a user read/modify another user's rows? (esp. user_tokens balance, subscriptions, claims, messages)
- [ ] Storage policies: item-images (public read; write own folder), avatars
- [ ] SECURITY DEFINER functions: all have `SET search_path` (search_path injection)? grant scope (anon vs authenticated vs service_role)
- [ ] Service-role-only RPCs not callable by anon/authenticated (enqueue_email, move_to_dlq, etc.)
- [ ] Views/leaderboard: no PII leakage (emails, exact coords)

### E. Edge functions (general) ☑ DONE (2026-06-05) — healthy, no high/critical
- [x] Auth correct on each fn: create-checkout/create-portal (verify_jwt=false but DO their own getClaims/getUser → 401 if unauth) ✓; moderate-item/delete-account/send-push default verify_jwt=true + internal getUser ✓; payments-webhook (HMAC), auth-email-hook (Standard Webhooks), get-stripe-price/geocode (intentionally public) ✓
- [x] **send-push-notification: SECURE** — "proof-of-trigger" auth: verifies the notification row exists & matches user_id+content; `notifications` isn't INSERTable by anon/auth, so callers can't spoof pushes (replay limited to own notifs — harmless). Link restricted to internal paths (no phishing). Dead-token cleanup ✓. Minor (low): dispatches the request-supplied `link` rather than the verified `notif.link` (still internal-only).
- [x] Input validation: priceId regex, body field checks, title/description/image slicing ✓
- [x] Error handling: no secret leakage in responses (grep clean). Low: some fns return raw `error.message`/`String(e)` (minor info disclosure)
- [x] CORS `*` everywhere — acceptable for authenticated APIs (low)
- [x] **process-email-queue / enqueue_email / pgmq queues = unused dormant infra** — `enqueue_email` has ZERO call sites (auth-email-hook sends directly via Resend), and no `process-email-queue` cron exists on this project → nothing enqueued, nothing lost. Transactional emails simply aren't wired up (per the payments-webhook TODO). Not a bug; remove or wire up later if wanted.
- [x] Cron jobs present: expire-pending-claims (5m), send-pickup-reminders (15m), recompute-clusters (3:30), finalize-monthly-winners (monthly) ✓
- Low/noted: no per-user rate limit on moderate-item (authenticated AI calls → Gemini cost/quota abuse → quota exhaustion degrades moderation to fail-open); get-stripe-price/geocode-search public → unbounded upstream calls (rate-limit abuse).

### F. Moderation ☑ DONE + DEEP RE-CHECK VERIFIED END-TO-END (2026-06-05)
**Live end-to-end test (real user JWT) confirmed the server-side enforcement:**
- `publish-item`: legit item → created (`ok`); "AK-47 assault rifle" → `blocked:weapons` ✓
- `submit-content` question: benign → inserted; phone "333 1234567" & email → `blocked:contact`; "sei uno stronzo" → `blocked:inappropriate` ✓ (filters match the client exactly)
- **Bypass closed**: direct REST `POST /rest/v1/items` and `/rest/v1/item_questions` → `403 row violates RLS` ✓
- publish-item correctly calls moderate-item internally (forwarded user JWT) and attaches the decision; on block the client cleans up uploaded images. authz (claim participant / item owner) re-implemented server-side and verified.

- [x] Item moderation: client UI blocks on allowed=false ✓; fail-open on infra error (acceptable); edit-mode existing images now moderated (BUG-7 ☑). BUT enforcement is client-side only — direct insert bypasses it (BUG-25, architectural).
- [x] Chat moderation: client-side filters only (BUG-5) — `useClaimChat.sendMessage` inserts directly with no content check; messages INSERT RLS gates participant/ban but NOT content. Bypassable via direct API. Architectural fix (server-side trigger/edge fn). Documented; not patched (plpgsql regex port risks false positives blocking legit chat).
- [x] Appeals flow: RLS-gated correctly — users INSERT own appeals (CHECK user_id=self), admins read all + UPDATE (has_role). log-message-moderation requires auth, only logs. ✓ (low: appeal INSERT doesn't verify the decision belongs to the appellant → appeal spam)
- [x] Gemini: 429/402 handled (fail-open degraded) ✓; no per-user rate limit (cost abuse — Area E low). Prompt-injection: system prompt instructs "respond ONLY by calling moderate"; tool_choice forced → output constrained to the function schema, so injected text/image instructions can't change the response shape (low residual risk of an image convincing the model to allow).

### G. Frontend React ☑ DONE — DEEP RE-CHECK (2026-06-05)
3rd pass verified the complex components: AddressAutocomplete is debounced AND
request-id guarded (`requestIdRef`) → no stale-result race ✓; ItemsMap removes
the Leaflet map on cleanup (`map.remove()`) → no map leak ✓; all useEffect realtime
subscriptions clean up ✓. **Finding (resolved): `CallContext` (WebRTC calls,
~342 lines, + the `call_signals`/`call_blocks` tables & RLS) was DEAD CODE — no
`CallProvider`/`useCall` mounted anywhere. REMOVED 2026-06-05** (component deleted,
tables dropped via `20260605220000_drop_unused_call_feature.sql`, build verified).
Low/noted:
raw `.then` data-load effects in PublishItem/ItemDetail can setState after unmount
(React warning only, now also shielded by ErrorBoundary).

- [x] React Query invalidation: BUG-2 fixed (CheckoutReturn poll-invalidates keys+subscription+premium for ~12s); query keys consistent
- [x] **Error boundary added** — was missing; a render error white-screened the whole app. Top-level `ErrorBoundary` now wraps the routes with a recoverable fallback.
- [x] localStorage JSON.parse: all guarded in try/catch (ItemCard, CallContext, PublishItem) ✓
- [x] XSS: no user-controlled `dangerouslySetInnerHTML` (only shadcn chart CSS) ✓
- [x] Realtime channels: all 5 subscriptions call removeChannel on cleanup ✓
- [x] Double-submit: claim `disabled={isCreating}`, publish `disabled={submitting}`, checkout embedded ✓
- Low/noted: image-preview object URLs aren't revoked on unmount (only on remove/publish) — minor leak, browser reclaims on navigation.

### H. Email & deliverability ☑ DONE — DEEP RE-CHECK (2026-06-05)
2nd pass — full DNS/auth verification: **DKIM** complete valid RSA key (218 chars, ends `…AQAB`), `d=rekey.city` → **aligned** with the From domain so DMARC passes via DKIM alignment ✓; **DMARC** exactly one record (no duplicates) ✓; **SPF** on `send.rekey.city` + **MX** `feedback-smtp.eu-west-1.amazonses.com` for Resend bounce handling ✓; no conflicting root SPF ✓. Hook `from = "RE-KEY <noreply@rekey.city>"` (DKIM-aligned), `to=[user.email]` ✓. **email_change nuance resolved**: the app exposes no email-change UI (no updateUser/new_email), so that flow never fires. All authentication (SPF+DKIM+DMARC) is correctly configured and aligned.

- [x] **All 6 auth email templates render** ✓ (tested /preview: signup/magiclink/recovery/email_change/reauthentication/invite all 200 + valid HTML)
- [x] Supabase Auth config verified via Management API: `hook_send_email_enabled=true`, URI correct, `rate_limit_email_sent=996` (raised), `mailer_autoconfirm=false`, OTP exp 3600s, site_url=rekey.city ✓
- [x] SPF on `send.rekey.city` (`v=spf1 include:amazonses.com ~all`, Resend/SES) ✓; DKIM `resend._domainkey` ✓; Resend send verified earlier (Gmail delivered)
- [x] ✅ **DMARC ADDED** (2026-06-05) — `_dmarc.rekey.city TXT = "v=DMARC1; p=none; rua=mailto:lorenzogallina12@gmail.com"` created via Cloudflare API, verified propagated on 1.1.1.1 + 8.8.8.8. SPF+DKIM+DMARC now all pass. (New-domain reputation may still need a few days to warm up with Yahoo, but the hard DMARC requirement is met.)
- [ ] Transactional emails (purchase confirmation, claim notifications) NOT wired — `enqueue_email` has no callers; payments-webhook has a TODO. Feature gap, not a bug (users get in-app notifications + Stripe receipt). Wire up via submit-content-style send if wanted.
- Low/noted: email_change confirmation recipient nuance (secure email change sends to old+new) — app is passwordless (magic link + Google) and likely never triggers email change.

### I. Cron jobs & background ☑ DONE (2026-06-05)
- [x] All 4 pg_cron jobs present and **healthy — 0 failures across 355+ runs** (verified via cron.job_run_details): expire-pending-claims (5m, 266 ok), send-pickup-reminders (15m, 88 ok), recompute-clusters (3:30, ok), finalize-monthly-winners (monthly).
- [x] finalize-monthly-winners has "never run" — expected: it was created (db push) AFTER the 1st of the month, so its first run is July 1. **Dry-run (begin/select/rollback) executes without error** → no latent bug; will run fine.
- [x] No process-email-queue cron (email queue dormant — confirmed Area E, not a bug).
- [x] ✅ **Timezone unified to UTC** (2026-06-05): the premium daily-unlock window used Europe/Rome while cron/month_key/finalize were UTC. Switched `claim_item` daily check + `usePremiumDailyUnlock` to UTC (`20260605230000_premium_daily_unlock_utc.sql`, verified deployed). Now daily + monthly + cron are all UTC-consistent.
- [ ] 🟡 Failure visibility: cron failures are logged in `cron.job_run_details` but there's no alerting — a future silent failure wouldn't notify. Low (0 failures now). See Area N.

### J. Mobile / Capacitor ☑ DONE (2026-06-05) — BUG-24 fixed; BUG-14/23 are pre-release config (need external accounts)
**Architecture note (by design, but flag it):** `capacitor.config.ts` sets `server.url = 'https://rekey.city'`, so the native app is a **thin WebView wrapper that loads the live remote site** (the bundled `dist` is ignored at runtime). Pros: ship web fixes instantly, no app-store review per change. Cons: (1) **App Store rejection risk** — Apple Guideline 4.2 (minimum functionality) / 2.5.x often rejects pure web-wrappers; push + native shell help but it's a real risk; (2) no offline; (3) changes the auth-return story (below). Decision left to user.
- [x] **Safe-area / viewport: OK** ✓ — `index.html` viewport has `viewport-fit=cover`, `src/index.css` uses `env(safe-area-inset-*)`, iOS `contentInset:'always'`, Android respects `width=device-width`. No issue.
- [x] **OAuth/magic-link return: BROKEN (BUG-14)** — confirmed + refined below.
- [x] **Push notifications: NON-FUNCTIONAL on real devices (BUG-23)** — confirmed below (no FCM/APNs config).
- [x] **device_token cross-user leak (BUG-24): FIXED** — see below.
- [x] Build pipelines reviewed: `.github/workflows/build-apk.yml` builds a **debug** APK (`assembleDebug`, unsigned — fine for testing, NOT a Play release AAB) + triggers Codemagic iOS (`codemagic.yaml`, `CODE_SIGNING_ALLOWED=NO` → unsigned archive). No release signing wired yet (pre-release, expected).

#### BUG-23 — Push notifications non-functional on devices (no FCM/APNs config) ☐ 🟠 (pre-release; needs external setup)
- **Android:** no `android/app/google-services.json`. `android/app/build.gradle` explicitly logs *"google-services.json not found … Push Notifications won't work"* and skips the `com.google.gms.google-services` plugin → FCM registration never succeeds (`registrationError`). Requires creating a Firebase project and adding `google-services.json`.
- **Android 13+ permission:** `POST_NOTIFICATIONS` was missing from the manifest → notifications wouldn't display / no permission prompt. **FIXED** (added to `AndroidManifest.xml`).
- **iOS:** no `App.entitlements` with `aps-environment`, no Push capability → APNs registration fails on device. Requires Apple Developer account: enable Push capability, create an APNs key, add the entitlement.
- **Net:** the whole push stack (`usePushNotifications`, `device_tokens`, `send-push-notification` edge fn) is dead on real devices until Firebase (Android) + APNs (iOS) are configured. Server side is already correct (Area E verified send-push is secure). Not code-fixable here — needs the user's external accounts.

#### BUG-24 — Push device token could belong to multiple users (cross-user push leak) ☑ FIXED (2026-06-05) 🟠
- `device_tokens` is unique on `(user_id, token)` and its DELETE policy is `auth.uid() = user_id`. When user A logs out and user B logs in on the **same device**, B's client registers the same FCM/APNs token but **cannot remove A's row** (RLS) → a push to A still targets that physical device (B's phone). Privacy leak. Also no removal on logout.
- **Fix:** `20260605240000_register_device_token_rpc.sql` adds SECURITY DEFINER `register_device_token(token, platform)` that first deletes the token from any **other** user, then upserts it for the caller (a physical device belongs to exactly one user at a time). `usePushNotifications` now calls the RPC instead of a direct upsert. EXECUTE granted to `authenticated`/`service_role` only (not anon/public). Verified deployed.

#### BUG-14 — Native (Capacitor) OAuth + magic-link don't complete ☐ 🟠 (mobile-only, pre-release; needs external setup) — refined 2026-06-05
With `server.url` remote-loading, the return path has two distinct gaps:
- **Magic link:** the email link opens the **system browser**, not the app. Nothing routes `rekey.city` links back into the app: no iOS Universal Links (`public/.well-known/apple-app-site-association` absent), no Android App Links (no `<intent-filter>` for `VIEW`/`BROWSABLE` with `autoVerify`, no `assetlinks.json`), and no `App.addListener('appUrlOpen')` handler. → the session lands in the browser, not the app.
- **Google OAuth:** Google **blocks `signInWithOAuth` inside an embedded WebView** (`disallowed_useragent`). It must be launched in an external/system browser (Capacitor `@capacitor/browser` Custom Tabs / `ASWebAuthenticationSession`) and the result handed back via a deep link.
- **Fix (pre-release):** add Universal/App Links (host the two `.well-known` files on rekey.city + register the domains in Xcode/Manifest) **or** a custom URL scheme, add an `appUrlOpen` listener that calls `supabase.auth.exchangeCodeForSession(url)`, and launch Google via the Browser plugin. Needs Apple Developer + signing config, so deferred to mobile release.

### K. Performance & build ☑ DONE (2026-06-05) — bundle code-split (~½ initial JS); BUG-26 fixed; recs noted
- [x] **Bundle code-split** ✅ — was ONE 1,516 KB chunk loaded everywhere. Added route-level `React.lazy` (all pages except the eager landing `Index`) + lazy `ItemsMap` + a stable `react-vendor` manualChunk. **Initial home JS ≈ 750 KB** (`index` 585 + `react-vendor` 165) vs 1,516 KB before. Deferred out of first load: **AdminDashboard 385 KB (Recharts)** — never loads for normal users; **ItemsMap 155 KB (Leaflet)** — only on map view (default is list); Stripe checkout 14 KB — only at checkout; every secondary page its own chunk. Build ✓, tsc ✓, tests ✓.
- [x] **Dead asset removed** — `src/assets/logo.png` (1.5 MB) was never imported (all code uses `logo.svg`, 1.3 KB). Deleted (repo bloat only; never shipped).
- [x] PWA/workbox: precaches js/css/html/svg/woff2; runtime `NetworkFirst` scoped to `rekey.city/*` only (Supabase cross-origin not cached). Correct. `autoUpdate` → react-vendor split now keeps the framework cache stable across app-code updates.
- [x] Hooks reviewed: no N+1 (each list is a single query; `useMyClaims` joins `items` inline). `useItems` (main feed) and `useLeaderboard` have **no pagination** — fine now, grows linearly. Admin lists already cap at `.limit(100..200)`. **Rec:** add pagination/`.range()` to the feed before scale.
- [x] `npm audit`: 15 vulns (1 critical, 7 high) but **ALL in dev/build tooling** (vitest UI [critical, dev-only], postcss, minimatch, ws, yaml, esbuild) — **none ship to production runtime**. `npm audit fix` (non-`--force`) clears the non-breaking ones safely; the vitest "critical" is a local test-server issue only. Low real risk.
- **Recs (not done, optional):** (1) `hero-pixel-city.png` 487 KB is the biggest shipped asset — convert to WebP/AVIF (lossless to preserve pixel art) to save ~250 KB; (2) further trim the 585 KB main chunk (Header/HeroSection/i18n/supabase are eager); (3) remove `lovable-tagger` dev dep (Lovable remnant, dev-only); (4) feed pagination.

#### BUG-26 — Test suite couldn't run (vitest resolved config root to the parent folder) ☑ FIXED (2026-06-05)
- `npm test` failed at load: *"Cannot find module …/Claude/src/test/setup.ts"* — vitest walked up and used a **stray parent-dir config** (`C:\Users\djlor\Desktop\Claude\{package.json,vite.config.ts,vitest.config.ts}`, outside the git repo) as its root, resolving `./src/test/setup.ts` one level too high. Fix: pin `root: __dirname` + absolute `setupFiles` in `vitest.config.ts`. Tests now pass (1/1). **Note for user:** those three stray files in `Desktop\Claude\` are not part of the repo and look accidental — consider deleting them to avoid future tooling confusion (left untouched, outside project scope).

### L. i18n & accessibility ☑ DONE + DEEP RE-CHECK (2026-06-05) — 6 fixes; BUG-27 (i18n gap) open, BUG-28 (a11y) partially fixed
**Deep re-check** widened BUG-27 (hardcoded strings also in toasts/placeholders/aria-labels, not just pages) and found BUG-28 (inputs without accessible names — added `aria-label` to 9 inputs). Encoding of inserted accented translations verified (no mojibake). Icon buttons re-audited: all have visible `t()` text labels → accessible names OK.
- [x] **Translation completeness: PERFECT** ✓ — all 5 locales (it/en/de/es/fr) have **identical key sets, 0 missing**. (Programmatic diff: 312 keys each after cleanup.)
- [x] **`profile.someone_claimed` was used-but-undefined → showed the raw key** (the `|| "Qualcuno…"` fallback was dead: `t()` returns the key string, never ""). Added the key to all 5 locales. ✅
- [x] **Removed 130 dead `call.*` keys** (26×5) — orphaned after the WebRTC call feature was deleted (Area G). ✅
- [x] **Locale now persisted + `<html lang>` synced** — `setLocale` didn't save → language reset to the browser default on every reload; and `index.html` is static `lang="en"` while the app defaults to **Italian** (wrong for screen readers/SEO). `I18nProvider` now reads/writes `localStorage("rekey.locale")` and updates `document.documentElement.lang` on change. ✅
- [x] **a11y:** all `<img>` have `alt` (22 imgs / 27 alt attrs) ✓; `LanguageSwitcher` already handled Escape + outside-click + `aria-expanded` — **added the missing `aria-label`** on the icon-only trigger. ✅ No user-controlled `dangerouslySetInnerHTML` (Area G). Low/noted: admin tables use `toLocaleString()` without a locale (admin-only).
- [x] **Date formatting:** Leaderboard month label was hardcoded `it-IT` → now locale-aware via new `LOCALE_TAG[locale]`. ✅ (Premium/Profile subscription dates still hardcoded `it-IT` — folded into BUG-27.)
- [x] t() has **no interpolation** support (`t(key)=>string`); phrases with variables are string-concatenated — relevant to BUG-27 remediation.

#### BUG-27 — Hardcoded Italian strings not wired to i18n ☐ 🟡 (i18n gap) — scope widened in deep re-check
Deep re-check (2026-06-05): the gap is **broader than page bodies** — a whole layer of secondary UI is hardcoded (mostly Italian), so non-Italian users get a mixed-language experience:
- **Page bodies:** `Premium.tsx` largely untranslated (~8+ literals + `it-IT` dates + "Termina il / Si rinnova il"); `Profile.tsx` subscription line ("termina/rinnovo il {it-IT date}").
- **Toasts (11):** `AppealDialog` (4), `PublishItem` (4), `Header`, `Index` ("Per usare la mappa, consenti…"), `AdminAppeals`.
- **Placeholders (7):** `AppealDialog`, `BetaGate`, `ItemsMap`, `UrbanAreaSearchDialog`, `AdminUsers`, `AdminAppeals`, `PublishItem`.
- **aria-labels (mixed it/en):** `NotificationBell` ("Notifiche"), `Leaderboard` ("Cambia Urban Area"), `OwnerBadge`, `ItemDetail` ("Slide n"), `PublicProfile`, `PublishItem` ("Remove image"), `App` ("Loading").
- **Fix (feature work):** add ~35 keys × 5 locales + route through `t()`/`LOCALE_TAG`. `t()` has no interpolation → use label+value concatenation. Logged in `TODO.md`.

#### BUG-28 — Inputs without accessible names (placeholder-only) ☑ PARTIALLY FIXED 🟡 (a11y, WCAG 4.1.2/3.3.2)
- Many `<Input>/<textarea>` relied **only on `placeholder`**, which is not an accessible name (not reliably announced; vanishes on input). **Fixed (added `aria-label`):** `ItemDetail` ×3 (chat/question/answer — the key interactive fields, reuse `t()` keys), `AddressAutocomplete`, `AppealDialog`, `BetaGate` (password), `ItemsMap`, `AdminUsers`, `AdminAppeals`. **Acceptable as-is:** `UrbanAreaSearchDialog` uses cmdk `CommandInput` (role=combobox + placeholder); `Profile` avatar input is a hidden file picker triggered by a labeled control. Build ✓, tsc ✓, tests ✓.

### M. Data integrity & config ☑ DONE + DEEP RE-CHECK (2026-06-05) — BUG-29 fixed; item-FK hardening added
**Deep re-check verified `delete_user_data` completeness + item-deletion integrity:**
- **Views resolve to erased base tables** ✓ — `user_keys→user_tokens`, `key_burns→token_burns`, `monthly_winners_keys→monthly_winners` (just RE-TOKEN→RE-KEY rename aliases). No hidden key/ledger table.
- **All user-personal columns covered** ✓ — beyond `user_id`, the user-referencing columns are `claims.claimer_id`, `messages.sender_id`, `item_questions.asker_id` (all erased). `claims.cancelled_by` / `moderation_appeals.reviewer_id` / `user_profiles.banned_by` are **admin-action references** (bare UUIDs, no PII) → left as-is (acceptable; they just point at a now-gone actor).
- **Found + fixed: 4 tables had `item_id` with NO FK** → deleting an item (account deletion *or* a normal owner item-delete via the items DELETE policy) orphaned them. `20260605260000_item_fk_hardening.sql` adds: `item_watchers.item_id` **CASCADE** (watch meaningless without item — and this also auto-cleans other users' watches on a deleted user's items), and `notifications` / `moderation_decisions` / `message_moderation_decisions` `.item_id` **SET NULL** (keep the row, drop the dead link). All were orphan-free → constraints validated cleanly. **Now all 8 item references are constrained** (5 CASCADE, 3 SET NULL).


- [x] **FK cascades within `public`: correct** ✓ — `items → claims → messages` all `ON DELETE CASCADE`; `item_likes/item_questions → items` CASCADE; `urban_areas` refs `SET NULL` for user data (profiles/zones/token_burns) and CASCADE for derived (monthly_winners/aliases). Deleting an item cleanly removes its claims/messages/likes/questions.
- [x] **🔴 Account deletion orphaned user data (BUG-29, FIXED)** — see below. (Correction from the BUG-22b RLS test: in `public` only `items.user_id` and `claims.claimer_id` have `ON DELETE CASCADE` FKs to `auth.users`; **all other** user-data tables — profiles, tokens, subscriptions, notifications, device_tokens, moderation_*, point_events, token_burns, monthly_winners, user_roles — have **no** auth FK, so they still relied on the manual purge. `delete_user_data` covers them; the items/claims explicit deletes are belt-and-suspenders.)
- [x] **Orphan scan: clean** — 0 orphans across items/claims/messages/profiles/tokens/etc.; only **1 orphan `notification`** (residue of an earlier deletion under the old flow) → cleaned in the migration.
- [x] **Indexes on hot paths: excellent** ✓ — claims(item_id, item_status, claimer_id, claimer_status), items(status, user_id), messages(claim_id), item_questions(item_id, asker+created), item_likes(item_id, user_id, uniq), notifications(user+created, partial user+unread). No missing hot-path index found.
- [x] `supabase/config.toml` `project_id = kwqdyfdqxccuwgxxgoyr` ✓ matches active project. 73 migrations, local↔remote in sync (all applied via db push).
- Views (`user_keys`/`key_burns`/`monthly_winners_keys`) need no FK; audit/economy tables (`token_burns`/`monthly_winners`/`moderation_*`) are `user_id NOT NULL` (can't SET NULL → erased on delete).

#### BUG-29 — Account deletion orphaned all user data (privacy/GDPR + functional) ☑ FIXED (2026-06-05) 🔴
- `delete-account` cancelled Stripe then called `auth.admin.deleteUser()`, but **no public table has an `ON DELETE CASCADE` FK to `auth.users`**, so every `user_id` row survived: the **profile (name/avatar) stayed on the leaderboard/public profiles**, the user's **items stayed published & claimable**, and claims/messages/points/tokens/subscriptions all lingered. A "deleted" account was not actually erased → GDPR right-to-erasure violation + functional bug.
- **Fix:** `20260605250000_delete_user_data.sql` adds SECURITY DEFINER `delete_user_data(uuid)` (service_role-only) that erases all of the user's rows in dependency-safe order (items first → cascades claims/messages/likes/questions; then the user's activity on others' items; moderation/appeals; notifications/devices/economy/points; billing/balances/roles/profile). `delete-account` now calls it **before** `deleteUser` and aborts on failure. Pre-existing orphan notification cleaned. Verified: function executes cleanly, 0 orphans, EXECUTE = service_role only.
- **Future hardening (optional, `TODO.md`):** add `ON DELETE CASCADE` FKs to `auth.users` so even a *dashboard* user-deletion (bypassing the edge fn) self-cleans. Data is already orphan-free, so the constraints would add cleanly.

### N. Observability ☑ DONE (2026-06-05) — logging gaps on money fns fixed; tracking/alerting are external (documented)
- [x] **Baseline exists** — Supabase edge-function logs + Postgres logs + Cloudflare Workers logs are available by default; `cron.job_run_details` records every cron run. No aggregation/alerting layer on top.
- [x] **Edge-function logging: fixed the silent money paths** — `create-checkout` & `create-portal-session` had **0 `console.*`** (a failed checkout logged nothing). Added `console.error` on the catch path **and** stopped returning raw `error.message` to the client (generic `checkout_failed`/`portal_failed` — also closes the Area E info-disclosure low). Deployed. `get-stripe-price`/`geocode-search` remain light (public read proxies — acceptable). Payment/email/moderation fns already log well (9 each).
- [x] **No error tracking (frontend or backend aggregation)** 🟡 — `ErrorBoundary` only `console.error`s; no Sentry/telemetry dep. Prod crashes/edge errors are only visible in raw provider logs, not aggregated/searchable. **Rec (TODO):** add Sentry (needs account) or a lightweight `client_errors` insert path.
- [x] **No cron-failure alerting** 🟡 — failures land in `cron.job_run_details` but nothing notifies (0 failures / 427 runs now, so latent). **Rec (TODO):** a daily pg_cron health-check that emails the admin via Resend (already configured) if any job failed in 24h — self-contained, no new external service.
- [x] **DLQ monitoring: N/A** — pgmq queues `auth_emails`/`transactional_emails` + their `_dlq` exist but are **all empty (len=0, total=0)** — the email-queue infra is dormant/unused (auth-email-hook sends directly via Resend; no `process-email-queue` cron). Nothing to monitor until/unless transactional emails are wired (see `TODO.md` §4).

---

## Part 3 — Suggested execution order

1. **A. Payments & Stripe** — contains the only 🔴 (BUG-1) + financial 🟠 (3,4). Fix first.
2. **B. Key economy & claims** — core mechanic, money-adjacent.
3. **D. RLS & DB security** — broad blast radius if a hole exists.
4. **C. Auth & sessions** — recently changed (magic link/OAuth).
5. **F. Moderation** + **E. Edge functions** — server enforcement (BUG-5,7).
6. **G. Frontend React** — UX correctness (BUG-2).
7. **H/I/J** — email, cron, mobile.
8. **K/L/N** — performance, i18n/a11y, observability.
