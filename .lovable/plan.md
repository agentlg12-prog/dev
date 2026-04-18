
## Refactor profilo & classifica

### Cambiamenti

**1. Rimuovere città** ovunque
- DB: drop colonna `city` da `user_profiles`
- Hook: rimuovere `useAvailableCities`, scope solo "country"
- Leaderboard: rimuovere toggle scope, chips per città, campo input città
- CityLeaderboardStrip: già usa "country", ok (ma rinominare concettualmente)

**2. Generazione automatica display_name**
- Nuova util frontend `generateFunnyName()` (es: "HappyPanda42", "CleverFox17") — lista aggettivi + animali in inglese + numero
- Al primo login (Profile o AuthContext o Leaderboard): se `user_profiles` non esiste o `display_name` è null → crea profilo con nome generato
- Modificabile dal profilo (campo già esistente nel form)

**3. Auto-detect nazione da geolocalizzazione**
- Al primo login/setup: chiedere `navigator.geolocation`, poi reverse geocoding via API gratuita (es: BigDataCloud `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=X&longitude=Y` — no API key)
- Salvare `country` automaticamente
- Modificabile dal profilo

**4. Profile page**
- Aggiungere sezione "Profilo classifica" in `Profile.tsx` con: display_name (modificabile), country (modificabile), punti (read-only)
- Rimuovere il setup form da `Leaderboard.tsx` (resta solo la visualizzazione)

**5. Leaderboard**
- Solo classifica per nazione
- Card "my rank" senza riferimenti città
- Rimuovere toggle e form setup (gestito da Profile)

### File da modificare
- Migration: drop `user_profiles.city`
- `src/lib/nameGenerator.ts` (nuovo)
- `src/lib/geoCountry.ts` (nuovo) — funzione async che ritorna codice/nome paese
- `src/hooks/useLeaderboard.ts` — semplifica
- `src/pages/Leaderboard.tsx` — rimuove setup, scope, città
- `src/pages/Profile.tsx` — aggiunge sezione profilo classifica con auto-init
- `src/components/CityLeaderboardStrip.tsx` — rinomina/aggiorna labels (rimuove city display)
- `src/i18n/translations.ts` — pulizia chiavi città, nuove chiavi profilo
