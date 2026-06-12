// Stripe charges everyone in EUR (the prices/price IDs are defined in EUR), so
// the UI must show EUR too — displaying $/£/¥ labels while billing in euro is a
// consumer-transparency problem (EU). We keep this helper (and its shape) so the
// call sites stay untouched, but it always returns the euro presentation.
export function getLocalCurrency(): { symbol: string; label: string } {
  return { symbol: "€", label: "0,99 €" };
}
