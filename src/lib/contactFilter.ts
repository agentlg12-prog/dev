// Detects attempts to share private contact info (phone numbers, addresses,
// emails, social handles, messaging links) inside public chat / Q&A.
// Returns true if the text appears to contain such info.

const PHONE_RE = /(?:(?:\+|00)\s?\d[\d\s().-]{6,}\d)|(?:\b\d[\d\s().-]{7,}\d\b)/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[A-Za-z0-9.-]+\s*(?:\.|\(dot\)|\[dot\])\s*[A-Za-z]{2,}/i;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/i;
const SOCIAL_RE = /(?:\b(?:whatsapp|telegram|signal|instagram|facebook|fb|tiktok|snapchat|messenger|wechat|viber|t\.me|wa\.me|ig:)\b)|@[A-Za-z0-9_.]{3,}/i;
// Italian/EU street keywords followed by a name + number (e.g. "via Roma 12", "corso Italia, 4")
const ADDRESS_RE = /\b(?:via|viale|v\.le|piazza|p\.zza|p\.za|corso|c\.so|largo|vicolo|strada|str\.|contrada|c\.da|calle|street|st\.|avenue|ave\.|road|rd\.|boulevard|blvd\.|platz|straße|strasse)\b[^.,\n]{1,40}\d{1,4}/i;
// Postal code + city (Italian 5-digit CAP, generic EU)
const POSTAL_RE = /\b\d{4,5}\s+[A-Za-zÀ-ÿ]{2,}/;
// Civic number patterns "n. 12" / "civico 12"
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
