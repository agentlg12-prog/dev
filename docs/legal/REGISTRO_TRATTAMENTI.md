# Registro dei Trattamenti
## RE-KEY — Zero Waste Marketplace

**Documento:** Registro delle attività di trattamento (Art. 30 GDPR)
**Versione:** 1.0
**Data:** 2026-06-14
**Titolare del trattamento:** [DA COMPLETARE: ragione sociale, indirizzo, P.IVA]
**DPO:** [DA COMPLETARE: nome e contatto del DPO, se nominato]

---

## Premesso

Il presente registro è redatto ai sensi dell'art. 30 del Regolamento (UE) 2016/679 (GDPR) e descrive le attività di trattamento di dati personali effettuate dalla piattaforma RE-KEY.

La piattaforma RE-KEY è un marketplace comunitario zero-waste che permette agli utenti di pubblicare e ritirare oggetti usati. Il servizio è accessibile via web e mobile (Capacitor).

**Infrastruttura tecnica:**
- Frontend: React/TypeScript SPA, hostata su Cloudflare Pages
- Backend: Supabase (PostgreSQL, Auth, Edge Functions, Storage, pg_cron)
- Pagamenti: Stripe (checkout embedded, abbonamenti)
- Moderazione AI: Google Gemini API
- Geocoding: OpenStreetMap / Photon (proxied server-side)
- Push: Firebase Cloud Messaging (FCM) / Apple Push Notification Service (APNs)
- Email: Resend (email transazionali)

---

## 1. Gestione Account e Autenticazione

| Campo | Dettaglio |
|---|---|
| **Finalità** | Creazione e gestione account utente, autenticazione, recupero accesso |
| **Base giuridica** | Esecuzione del contratto (Art. 6.1.b GDPR) |
| **Categorie di dati** | Email, nome visualizzato, avatar URL, paese, lingua preferita, token di autenticazione, identificatori OAuth (Google) |
| **Categorie di interessati** | Utenti registrati |
| **Destinatari** | Supabase Auth (fornitore di autenticazione), Google (se login OAuth) |
| **Trasferimenti extra-UE** | Supabase Inc. (USA) — SCCs / Data Privacy Framework |
| **Conservazione** | Fino alla cancellazione dell'account |
| **Misure di sicurezza** | RLS su tutte le tabelle, nessuna password memorizzata (magic link), JWT su tutte le edge functions, crittografia in transito (TLS 1.3) e a riposo |

---

## 2. Pubblicazione e Ritiro Oggetti

| Campo | Dettaglio |
|---|---|
| **Finalità** | Permettere agli utenti di pubblicare oggetti da dare e di richiederne il ritiro |
| **Base giuridica** | Esecuzione del contratto (Art. 6.1.b GDPR) |
| **Categorie di dati** | Titolo oggetto, descrizione, immagini, coordinate geografiche (sfocate pubbliche / esatte private), indirizzo testuale (zona/quartiere), messaggi di chat |
| **Categorie di interessati** | Utenti registrati (pubblicatori e richiedenti) |
| **Destinatari** | Supabase (database, storage), Cloudflare (CDN per immagini) |
| **Trasferimenti extra-UE** | Supabase Inc. (USA), Cloudflare Inc. (USA) — SCCs / DPF |
| **Conservazione** | Fino alla cancellazione dell'account; le immagini vengono eliminate con l'account |
| **Misure di sicurezza** | RLS: coordinate esatte solo service-role; indirizzo completo visibile solo al proprietario e al claimer attivo; immagini in bucket storage con policy folder-scoped |

---

## 3. Acquisto Key e Abbonamento Premium

| Campo | Dettaglio |
|---|---|
| **Finalità** | Vendita di Key (valuta interna) e abbonamento Premium, gestione pagamenti e rinnovi |
| **Base giuridica** | Esecuzione del contratto (Art. 6.1.b GDPR) |
| **Categorie di dati** | ID transazione Stripe, importi, stato abbonamento, ID cliente Stripe, ID pagamento, data rinnovo |
| **Categorie di interessati** | Utenti registrati che effettuano acquisti |
| **Destinatari** | Stripe Inc. (processore di pagamento) |
| **Trasferimenti extra-UE** | Stripe Inc. (USA) — SCCs, PCI-DSS, DPA |
| **Conservazione** | Dati di transazione: 10 anni (obblighi fiscali). Dati abbonamento: fino alla cancellazione account + periodo di contestazione |
| **Misure di sicurezza** | Nessun dato di carta memorizzato da RE-KEY; Stripe gestisce tutti i dati di pagamento; verifica firma webhook (HMAC); chiavi di idempotenza per evitare doppi addebiti |

---

## 4. Moderazione Contenuti (AI)

| Campo | Dettaglio |
|---|---|
| **Finalità** | Rilevamento automatico di contenuti illegali o inappropriati (armi, droga, beni rubati, contenuti per adulti, violenza, odio, dati personali esposti) |
| **Base giuridica** | Legittimo interesse (Art. 6.1.f GDPR) — sicurezza della piattaforma e conformità legale |
| **Categorie di dati** | Titolo oggetto, descrizione, immagini, messaggi di chat (solo per la durata dell'analisi) |
| **Categorie di interessati** | Utenti registrativi che pubblicano contenuti |
| **Destinatari** | Google LLC (Gemini API per l'analisi AI) |
| **Trasferimenti extra-UE** | Google LLC (USA) — SCCs, DPA |
| **Conservazione** | Log decisioni di moderazione: 180 giorni. Il contenuto originale non viene conservato dopo l'analisi (solo esito, categoria, motivazione) |
| **Misure di sicurezza** | Fail-open su errori infrastruttuali; processo di ricorso umano disponibile; tutte le decisioni loggate con motivo e categoria; diritto alla spiegazione; nessun profiling comportamentale |

---

## 5. Geolocalizzazione

| Campo | Dettaglio |
|---|---|
| **Finalità** | Mostrare oggetti nelle vicinanze, determinare l'area urbana per la classifica |
| **Base giuridica** | Consenso (Art. 6.1.a GDPR + ePrivacy Art. 5(3)) |
| **Categorie di dati** | Coordinate GPS del dispositivo (esatte), coordinate sfocate (300–500 m offset stabile), area urbana |
| **Categorie di interessati** | Utenti registrati che attivano la geolocalizzazione |
| **Destinatari** | Supabase (database), OpenStreetMap / Photon (geocoding server-side) |
| **Trasferimenti extra-UE** | Supabase Inc. (USA) — SCCs / DPF. OSM Foundation (UE) — nessun PII trasmesso |
| **Conservazione** | Coordinate esatte: fino alla cancellazione dell'account. Coordinate sfocate: collegate all'oggetto fino alla sua rimozione |
| **Misure di sicurezza** | Consenso obbligatorio prima di ogni accesso al GPS; coordinate esatte mai pubbliche; geocoding server-side (nessuna chiamata diretta dal browser); consenso revocabile in qualsiasi momento |

---

## 6. Notifiche Push

| Campo | Dettaglio |
|---|---|
| **Finalità** | Inviare notifiche su nuove richieste di ritiro, promemoria, aggiornamenti moderazione, rinnovo Premium |
| **Base giuridica** | Consenso (Art. 6.1.a GDPR) |
| **Categorie di dati** | Token dispositivo, piattaforma (Android/iOS), preferenze notifiche |
| **Categorie di interessati** | Utenti registrati che accettano le notifiche push |
| **Destinatari** | Google LLC (FCM, Android), Apple Inc. (APNs, iOS) |
| **Trasferimenti extra-UE** | Google LLC (USA), Apple Inc. (USA) — SCCs, DPA |
| **Conservazione** | Fino al logout o cancellazione dell'account |
| **Misure di sicurezza** | Contenuto notifica generato solo dal sistema; nessun link controllabile dall'utente; token memorizzati con RLS |

---

## 7. Classifica (Leaderboard) e Reputazione

| Campo | Dettaglio |
|---|---|
| **Finalità** | Calcolare e visualizzare i punti degli utenti, gestire la classifica mensile, assegnare premi |
| **Base giuridica** | Esecuzione del contratto (Art. 6.1.b GDPR) |
| **Categorie di dati** | Punti, scambi completati, area urbana, badge Premium |
| **Categorie di interessati** | Utenti registrati |
| **Destinatari** | Supabase (database) |
| **Trasferimenti extra-UE** | Supabase Inc. (USA) — SCCs / DPF |
| **Conservazione** | Fino alla cancellazione dell'account |
| **Misure di sicurezza** | Nessun dato sensibile inferito; i punti sono basati solo sull'attività; cancellazione completa con l'account |

---

## 8. Email Transazionali

| Campo | Dettaglio |
|---|---|
| **Finalità** | Inviare email per: nuove richieste di ritiro, promemoria ritiro, conferma acquisto, azioni di moderazione, rinnovo Premium |
| **Base giuridica** | Esecuzione del contratto (Art. 6.1.b GDPR) |
| **Categorie di dati** | Indirizzo email, contenuto della notifica, link all'app |
| **Categorie di interessati** | Utenti registrati |
| **Destinatari** | Resend Inc. (delivery email) |
| **Trasferimenti extra-UE** | Resend Inc. (USA) — SCCs, DPA |
| **Conservazione** | Log invio email: 90 giorni. Dati di soppressione (bounce/complaint): fino a revoca |
| **Misure di sicurezza** | Dedup per notification ID; rispetto lista soppressioni; link validati come path interni only; crittografia in transito |

---

## 9. Prevenzione Frodi e Abusi

| Campo | Dettaglio |
|---|---|
| **Finalità** | Rilevare e prevenire utilizzo fraudolento della piattaforma (spam, account multipli, abuso rate-limit) |
| **Base giuridica** | Legittimo interesse (Art. 6.1.f GDPR) |
| **Categorie di dati** | Pattern di attività, indirizzo IP (via Supabase Auth), informazioni dispositivo, log rate-limiting |
| **Categorie di interessati** | Utenti registrati e visitatori |
| **Destinatari** | Supabase (database, auth), Stripe (fraud detection lato pagamenti) |
| **Trasferimenti extra-UE** | Supabase Inc. (USA), Stripe Inc. (USA) — SCCs / DPF |
| **Conservazione** | Log rate-limiting: purge giornaliera. Log attività: 90 giorni |
| **Misure di sicurezza** | Rate limiting su edge functions; RLS; nessun dato di profiling condiviso con terzi |

---

## 10. Conformità Fiscale e Legale

| Campo | Dettaglio |
|---|---|
| **Finalità** | Conservare i record delle transazioni per adempiere agli obblighi fiscali e contabili |
| **Base giuridica** | Obbligo legale (Art. 6.1.c GDPR) |
| **Categorie di dati** | ID transazione, importi, date, ID cliente Stripe |
| **Categorie di interessati** | Utenti che effettuano acquisti |
| **Destinatari** | Stripe Inc. (record di pagamento), commercialista/fisco |
| **Trasferimenti extra-UE** | Stripe Inc. (USA) — SCCs, PCI-DSS |
| **Conservazione** | 10 anni dalla transazione (obblighi fiscali italiani) |
| **Misure di sicurezza** | Accesso limitato al solo personale autorizzato; crittografia a riposo |

---

## Diritti degli Interessati

| Diritto | Art. GDPR | Implementazione |
|---|---|---|
| Accesso | 15 | Export dati via edge function `export-user-data` (JSON) |
| Rettifica | 16 | Modifica profilo in-app (nome, paese, avatar) |
| Cancellazione | 17 | Eliminazione account in-app via RPC `delete_user_data` (cascading) |
| Limitazione | 18 | Sospensione account (ban) |
| Portabilità | 20 | Export in formato JSON |
| Opposizione | 21 | Revoca consenso via banner; opt-out notifiche |
| Decisioni automatizzate | 22 | Moderazione AI con ricorso umano; motivazione fornita |

---

## Revisioni del Registro

| Versione | Data | Autore | Modifiche |
|---|---|---|---|
| 1.0 | 2026-06-14 | — | Prima versione |

---

*Questo registro deve essere aggiornato ogni qualvolta si introducano nuove attività di trattamento o si modifichino quelle esistenti.*
