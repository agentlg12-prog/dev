export function getLocalCurrency(): { symbol: string; label: string } {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const lang = navigator.language || "";

  // UK
  if (tz.startsWith("Europe/London") || lang.startsWith("en-GB")) {
    return { symbol: "£", label: "£0.99" };
  }
  // US, Canada, Australia, etc.
  if (
    tz.startsWith("America/") ||
    tz.startsWith("Australia/") ||
    tz.startsWith("Pacific/") ||
    lang.startsWith("en-US") ||
    lang.startsWith("en-AU") ||
    lang.startsWith("en-CA")
  ) {
    return { symbol: "$", label: "$0.99" };
  }
  // Japan
  if (tz.startsWith("Asia/Tokyo") || lang.startsWith("ja")) {
    return { symbol: "¥", label: "¥150" };
  }
  // Default: Europe (EUR)
  return { symbol: "€", label: "0,99 €" };
}
