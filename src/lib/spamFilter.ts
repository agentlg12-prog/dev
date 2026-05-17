// Antispam detection for public Q&A messages.
// Returns the first matching spam kind, or null when the text looks clean.

export type SpamKind = "repeated_chars" | "all_caps" | "promo" | "duplicate" | "rate_limit";

export interface SpamHistoryEntry {
  content: string;
  created_at: string; // ISO timestamp
}

const PROMO_RE = /\b(sconto|sconti|offert[ae]|promo(zione)?|gratis|gratuit[oa]|coupon|saldi|vendita|compra(?:te|telo)?|guadagn(?:a|are|i)|click\s*(?:qui|here)|visita|iscrivit[ei]|abbonat[ei]|discount|free\s*(?:money|gift|trial)|buy\s*now|sale|deal|earn\s*money|subscribe|join\s*now|gratuit[es]?|oferta|descuento|barato|compra\s*ya|gratis|gagner|gratuit|achetez|rabatt|kostenlos|kaufen|jetzt\s*kaufen)\b/i;

function normalize(s: string): string {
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

  // Rate limit: 5/min or 20/hour
  const lastMinute = recent.filter((h) => now - h.ts < 60_000).length;
  const lastHour = recent.filter((h) => now - h.ts < 3_600_000).length;
  if (lastMinute >= 5 || lastHour >= 20) return "rate_limit";

  // Duplicate (24h)
  const normNew = normalize(raw);
  const dayAgo = now - 24 * 3_600_000;
  const isDuplicate = recent.some((h) => h.ts >= dayAgo && normalize(h.content) === normNew);
  if (isDuplicate) return "duplicate";

  return null;
}