// Detects inappropriate language (insults, slurs, sexual/violent content, threats)
// in chat messages and Q&A. Multi-language: IT, EN, ES, FR, DE.
// Uses word-boundary regex on a normalized lowercase string to limit false positives.

// Group patterns (use word boundaries; allow common letter substitutions where useful).
const PATTERNS: RegExp[] = [
  // Italian insults / slurs / sexual
  /\b(stronz[oai]+|coglion[ei]+|bastard[oai]+|figli[oa]?\s*di\s*put[ta]+n[ae]?|puttan[ae]+|troi[ae]+|merd[ae]+|cazz[oi]+|vaffanculo|fanculo|culo|frocio|negr[oai]+|terron[ei]+|zoccol[ae]+|mongoloid[eoi]+|ritardat[oai]+|pirla|minchia|fottit[ie]|porca\s*put[ta]+n[ae]?)\b/i,
  // English insults / slurs / sexual
  /\b(fuck(ing|ed|er)?|shit|bitch|asshole|bastard|cunt|dick|pussy|whore|slut|motherfucker|nigger|nigga|faggot|retard|tranny|chink|spic|kike|cock|wanker)\b/i,
  // Spanish
  /\b(mierda|puta|puto|cabr[oó]n|gilipollas|maric[oó]n|coño|pendejo|chinga(r|te)?|verga|joder|zorra)\b/i,
  // French
  /\b(merde|putain|connard|connasse|salope|encul[ée]+|pédé|pute|nique(r|tamère)?|bite|couill(es|on))\b/i,
  // German
  /\b(scheiße|scheisse|arschloch|fotze|hurensohn|wichser|schlampe|schwuchtel|nutte|fick(en|er|st)?)\b/i,
  // Threats / violence (multi-lang, simple)
  /\b(ti\s*ammazzo|ti\s*uccido|ti\s*meno|kill\s*you|i'?ll\s*kill|i\s*will\s*kill|te\s*mato|te\s*voy\s*a\s*matar|je\s*vais\s*te\s*tuer|ich\s*bringe\s*dich\s*um)\b/i,
];

export type InappropriateKind = "profanity" | "hate" | "threat";

export function containsInappropriateContent(text: string): boolean {
  if (!text) return false;
  const t = text.normalize("NFKC").toLowerCase();
  return PATTERNS.some((re) => re.test(t));
}
