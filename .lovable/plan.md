## Obiettivo

Produrre un singolo file Markdown esaustivo (`/mnt/documents/DOCUMENTAZIONE_TECNICA.md`) che documenti tutte le funzionalità correnti della piattaforma, scaricabile come artifact.

## Contenuto del documento

1. **Panoramica prodotto**
   - Concept zero-waste, modello a token (0.99 valuta locale, pacchetti 1/5/10/20)
   - Ricavato a sostegno piattaforma + 1/3 a progetti ecosostenibili
   - Stack: React 18 + Vite + TS + Tailwind + shadcn/ui, Lovable Cloud (Supabase)

2. **Identità visiva e i18n**
   - Bold & Minimal, Space Grotesk, primary teal #2A9D8F
   - I18nContext + translations, LanguageSwitcher, ThemeContext

3. **Autenticazione**
   - Email/password + Google + Apple
   - AuthContext, flussi login/logout, niente profili utente forzati (ma esiste `user_profiles` per punti/avatar/display_name)
   - Ruoli admin via `user_roles` + `has_role()`

4. **Routing e pagine** (tabella per ognuna delle 14 pagine in `src/pages` con scopo, dati letti, azioni)

5. **Funzionalità core**
   - Pubblicazione oggetti (`PublishItem` + moderazione AI `moderate-item`)
   - Esplorazione (`Index`, `ItemCard`, `ItemsMap`, `CategoryFilter`, `LocationFilter`, `CityLeaderboardStrip`)
   - Dettaglio oggetto + Q&A pubbliche + likes
   - Sistema claim/ritiro (claim, queue per premium, scadenza 3 giorni, refund token, conferma pickup, +100 punti owner / +10 publish)
   - Chat 1-to-1 per claim (`useClaimChat`, filtro contatti, moderazione `log-message-moderation`)
   - Chiamate (stato corrente: WebRTC via `CallContext` + `call_signals` + `call_blocks`; piano migrazione Twilio descritto in `.lovable/plan.md`)
   - Notifiche in-app (`notifications` + trigger `notify_*`) + push (`device_tokens`, `usePushNotifications`, `send-push-notification` con Firebase)
   - Moderazione AI item + appelli utente (`moderation_decisions`, `moderation_appeals`, pagine Appeals e AdminAppeals)
   - Token shop + Stripe Embedded Checkout (`TokenShop`, `Checkout`, `create-checkout`, `payments-webhook`, `get-stripe-price`)
   - Premium subscription (`Premium`, `useSubscription`, `subscriptions`, `create-portal-session`)
   - Leaderboard + profilo pubblico
   - Cancellazione account (`delete-account`)
   - Geocoding indirizzi (`geocode-search`, `AddressAutocomplete`)

6. **Schema database** (per ogni tabella delle 16 in Supabase: colonne, default, RLS policies, scopo)
   - call_blocks, call_signals, claims, device_tokens, item_likes, item_questions, items, message_moderation_decisions, messages, moderation_appeals, moderation_decisions, notifications, subscriptions, user_profiles, user_roles, user_tokens

7. **Database functions** (per ognuna: firma, scopo, logica chiave)
   - `claim_item`, `cancel_claim`, `confirm_pickup`, `promote_next_claim`, `get_queue_position`, `get_user_reliability`, `has_role`, `has_active_subscription`, `award_points_on_item_publish`, `notify_*` (4 trigger), `dispatch_push_notification`, `update_updated_at_column`

8. **Edge functions** (per ognuna: input, output, secrets usati, verify_jwt)
   - create-checkout, create-portal-session, delete-account, geocode-search, get-stripe-price, log-message-moderation, moderate-item, payments-webhook, send-push-notification

9. **Storage**
   - Buckets `item-images` e `avatars` (entrambi pubblici)

10. **Secrets configurati**
    - Stripe sandbox + webhook, Firebase service account, Lovable AI key, chiavi Supabase

11. **Sicurezza & RLS**
    - Pattern auth.uid() su tutte le tabelle; service role per webhook/moderazione
    - Filtri contatti (`contactFilter.ts`) e contenuti inappropriati (`inappropriateFilter.ts`)

12. **Mobile**
    - Capacitor configurato (`capacitor.config.ts`)

13. **Roadmap nota**
    - Migrazione chiamate WebRTC → Twilio (sintesi `.lovable/plan.md`)

## Output

Singolo file `DOCUMENTAZIONE_TECNICA.md` in `/mnt/documents/`, fornito come `<lov-artifact>` scaricabile. Stima: ~25-35 KB di Markdown, ~30-50 pagine stampate.

## Note

- Solo lettura del codice + dati già in contesto. Nessuna modifica al progetto.
- Documento in italiano (lingua dell'utente e dell'app).
