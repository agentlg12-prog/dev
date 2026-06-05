// Server-side copy of the client content filters (src/lib/{contactFilter,
// spamFilter,inappropriateFilter}.ts). Kept VERBATIM so server enforcement
// matches the client UX exactly (no divergence). If you change one, change both.

// ---------------- contact info ----------------
const PHONE_RE = /(?:(?:\+|00)\s?\d[\d\s().-]{6,}\d)|(?:\b\d[\d\s().-]{7,}\d\b)/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[A-Za-z0-9.-]+\s*(?:\.|\(dot\)|\[dot\])\s*[A-Za-z]{2,}/i;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/i;
const SOCIAL_RE = /(?:\b(?:whatsapp|telegram|signal|instagram|facebook|fb|tiktok|snapchat|messenger|wechat|viber|t\.me|wa\.me|ig:)\b)|@[A-Za-z0-9_.]{3,}/i;
const ADDRESS_RE = /\b(?:via|viale|v\.le|piazza|p\.zza|p\.za|corso|c\.so|largo|vicolo|strada|str\.|contrada|c\.da|calle|street|st\.|avenue|ave\.|road|rd\.|boulevard|blvd\.|platz|straße|strasse)\b[^.,\n]{1,40}\d{1,4}/i;
const POSTAL_RE = /\b\d{4,5}\s+[A-Za-zÀ-ÿ]{2,}/;
const CIVIC_RE = /\b(?:n\.?|num\.?|numero|civico)\s*\d{1,4}\b/i;

export type ContactKind = "phone" | "email" | "url" | "social" | "address";

export function detectContactInfo(text: string): ContactKind | null {
  if (!text) return null;
  const t = text.normalize("NFKC");
  if (EMAIL_RE.test(t)) return "email";
  if (URL_RE.test(t)) return "url";
  if (SOCIAL_RE.test(t)) return "social";
  if (ADDRESS_RE.test(t) || POSTAL_RE.test(t) || CIVIC_RE.test(t)) return "address";
  if (PHONE_RE.test(t)) return "phone";
  return null;
}
export function containsContactInfo(text: string): boolean {
  return detectContactInfo(text) !== null;
}

// ---------------- inappropriate ----------------
const INAPPROPRIATE_PATTERNS: RegExp[] = [
  /\b(stronz[oai]+|coglion[ei]+|bastard[oai]+|figli[oa]?\s*di\s*put[ta]+n[ae]?|puttan[ae]+|troi[ae]+|merd[ae]+|cazz[oi]+|vaffanculo|fanculo|culo|frocio|negr[oai]+|terron[ei]+|zoccol[ae]+|mongoloid[eoi]+|ritardat[oai]+|pirla|minchia|fottit[ie]|porca\s*put[ta]+n[ae]?)\b/i,
  /\b(fuck(ing|ed|er)?|shit|bitch|asshole|bastard|cunt|dick|pussy|whore|slut|motherfucker|nigger|nigga|faggot|retard|tranny|chink|spic|kike|cock|wanker)\b/i,
  /\b(mierda|puta|puto|cabr[oó]n|gilipollas|maric[oó]n|coño|pendejo|chinga(r|te)?|verga|joder|zorra)\b/i,
  /\b(merde|putain|connard|connasse|salope|encul[ée]+|pédé|pute|nique(r|tamère)?|bite|couill(es|on))\b/i,
  /\b(scheiße|scheisse|arschloch|fotze|hurensohn|wichser|schlampe|schwuchtel|nutte|fick(en|er|st)?)\b/i,
  /\b(ti\s*ammazzo|ti\s*uccido|ti\s*meno|kill\s*you|i'?ll\s*kill|i\s*will\s*kill|te\s*mato|te\s*voy\s*a\s*matar|je\s*vais\s*te\s*tuer|ich\s*bringe\s*dich\s*um)\b/i,
];
export function containsInappropriateContent(text: string): boolean {
  if (!text) return false;
  const t = text.normalize("NFKC").toLowerCase();
  return INAPPROPRIATE_PATTERNS.some((re) => re.test(t));
}

// ---------------- spam ----------------
export type SpamKind = "repeated_chars" | "all_caps" | "promo" | "duplicate" | "rate_limit";
export interface SpamHistoryEntry { content: string; created_at: string; }

const PROMO_RE = /\b(sconto|sconti|offert[ae]|promo(zione)?|gratis|gratuit[oa]|coupon|saldi|vendita|compra(?:te|telo)?|guadagn(?:a|are|i)|click\s*(?:qui|here)|visita|iscrivit[ei]|abbonat[ei]|discount|free\s*(?:money|gift|trial)|buy\s*now|sale|deal|earn\s*money|subscribe|join\s*now|gratuit[es]?|oferta|descuento|barato|compra\s*ya|gratis|gagner|gratuit|achetez|rabatt|kostenlos|kaufen|jetzt\s*kaufen)\b/i;

function normalizeSpam(s: string): string {
  return s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
}
function hasRepeatedChars(text: string): boolean {
  if (/(.)\1{5,}/.test(text)) return true;
  const letters = text.replace(/\s+/g, "");
  if (letters.length >= 10) {
    const counts = new Map<string, number>();
    for (const ch of letters) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    const max = Math.max(...counts.values());
    if (max / letters.length >= 0.8) return true;
  }
  return false;
}
function isAllCaps(text: string): boolean {
  const letters = text.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length < 15) return false;
  const upper = letters.replace(/[^A-ZÀ-Þ]/g, "").length;
  return upper / letters.length >= 0.8;
}
export function detectSpam(text: string, history: SpamHistoryEntry[] = []): SpamKind | null {
  if (!text) return null;
  const raw = text.trim();
  if (!raw) return null;
  if (hasRepeatedChars(raw)) return "repeated_chars";
  if (isAllCaps(raw)) return "all_caps";
  if (PROMO_RE.test(raw)) return "promo";
  const now = Date.now();
  const recent = history
    .map((h) => ({ ...h, ts: new Date(h.created_at).getTime() }))
    .filter((h) => Number.isFinite(h.ts));
  const lastMinute = recent.filter((h) => now - h.ts < 60_000).length;
  const lastHour = recent.filter((h) => now - h.ts < 3_600_000).length;
  if (lastMinute >= 5 || lastHour >= 20) return "rate_limit";
  const normNew = normalizeSpam(raw);
  const dayAgo = now - 24 * 3_600_000;
  const isDuplicate = recent.some((h) => h.ts >= dayAgo && normalizeSpam(h.content) === normNew);
  if (isDuplicate) return "duplicate";
  return null;
}
