# Fix banner token su mobile

## Problema

Il banner "Ritira oggetti inutilizzati con 1 Token = 0,99€" + pulsante "Acquista ora" si vede in modo diverso a seconda del browser mobile (Safari, Chrome, Firefox, browser in‑app di Instagram/Facebook ecc.). In alcuni casi il pulsante "Acquista ora" sparisce o esce dallo schermo.

## Causa

Nel file `src/components/HeroSection.tsx` il banner ha questa struttura:

- `w-fit` + `flex-row` con tutti gli elementi in riga (icona radar, testo, pulsante).
- Il testo usa `whitespace-pre-line` con `\n` forzato e su `sm:` diventa `whitespace-nowrap`.
- Il pulsante è `shrink-0`, ma il container è `w-fit max-w-full`: su viewport stretti (es. 360px) la somma di icona + testo + pulsante può superare la larghezza disponibile, e il pulsante viene spinto fuori dall'area visibile o coperto dal padding del browser (le barre URL dinamiche di Safari/Chrome iOS cambiano la viewport effettiva).
- Inoltre `text-left whitespace-pre-line` su mobile crea due righe diverse per lingua, peggiorando l'allineamento.

Il comportamento "diverso tra browser" deriva dal fatto che ogni browser mobile riserva un'area diversa per la barra di navigazione, quindi la larghezza utile cambia e il layout `w-fit` non si adatta.

## Soluzione

Rendere il banner pienamente responsive e prevedibile su qualsiasi browser:

1. **Layout adattivo**: su mobile (`< sm`) passare a `flex-col` con icona+testo in alto e pulsante "Acquista ora" a tutta larghezza sotto. Su `sm+` mantenere il layout in riga attuale.
2. **Larghezza**: sostituire `w-fit max-w-full` con `w-full max-w-md` su mobile e `sm:w-fit` su desktop, così il banner occupa una larghezza coerente indipendentemente dal browser.
3. **Testo**: rimuovere il `\n` forzato in `hero.token_text` (in tutte le lingue) e lasciare che il testo vada a capo naturalmente. Mantenere `whitespace-nowrap` solo su `sm+`.
4. **Pulsante**: su mobile diventa `w-full` per essere sempre visibile e cliccabile; su `sm+` resta compatto come ora.
5. **Padding sicuro**: aggiungere un piccolo margine orizzontale al container per evitare che tocchi i bordi quando il browser mobile riduce la viewport.

Nessuna modifica all'animazione radar del token (che resta come configurata ora: 2.64s).

## File da modificare

- `src/components/HeroSection.tsx` — ristrutturazione del blocco `data-section="token-banner"`.
- `src/i18n/translations.ts` — rimuovere `\n` da `hero.token_text` nelle 5 lingue (it, en, de, es, fr).

## Risultato atteso

Il banner e il pulsante "Acquista ora" saranno sempre visibili e ben proporzionati su qualunque browser mobile, indipendentemente dalla barra URL dinamica.
