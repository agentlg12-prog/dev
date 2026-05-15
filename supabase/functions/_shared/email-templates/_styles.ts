export const styles = {
const FONT = '"Space Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif'
const GOLD = 'hsl(43, 74%, 49%)'
const INK = 'hsl(220, 9%, 13%)'
const MUTED = 'hsl(220, 9%, 46%)'

export const styles = {
  main: {
    backgroundColor: '#ffffff',
    fontFamily: FONT,
    margin: 0,
    padding: '32px 16px',
  },
  container: {
    maxWidth: '520px',
    margin: '0 auto',
    backgroundColor: '#ffffff',
    border: '1px solid hsl(220, 13%, 91%)',
    borderRadius: '16px',
    overflow: 'hidden',
  },
  header: {
    backgroundColor: INK,
    padding: '28px 32px',
    textAlign: 'center' as const,
  },
  brand: {
    fontSize: '28px',
    fontWeight: 'bold' as const,
    color: '#ffffff',
    margin: 0,
    letterSpacing: '-0.02em',
    lineHeight: 1,
  },
  brandDot: { color: GOLD },
  body: {
    padding: '36px 32px 32px',
  },
  h1: {
    fontSize: '22px',
    fontWeight: 'bold' as const,
    color: INK,
    margin: '0 0 18px',
    letterSpacing: '-0.01em',
    lineHeight: 1.25,
  },
  text: {
    fontSize: '15px',
    color: MUTED,
    lineHeight: 1.65,
    margin: '0 0 22px',
  },
  link: { color: INK, textDecoration: 'underline' },
  buttonWrap: { textAlign: 'center' as const, margin: '8px 0 28px' },
  button: {
    backgroundColor: GOLD,
    color: '#ffffff',
    fontSize: '15px',
    fontWeight: '600' as const,
    borderRadius: '12px',
    padding: '14px 28px',
    textDecoration: 'none',
    display: 'inline-block',
    letterSpacing: '0.01em',
  },
  divider: {
    borderTop: '1px solid hsl(220, 13%, 91%)',
    margin: '8px 0 20px',
  },
  footer: {
    fontSize: '13px',
    color: MUTED,
    lineHeight: 1.6,
    margin: 0,
  },
  outerFooter: {
    textAlign: 'center' as const,
    fontSize: '12px',
    color: MUTED,
    margin: '20px auto 0',
    maxWidth: '520px',
  },
  code: {
    fontFamily: 'ui-monospace, Menlo, Courier, monospace',
    fontSize: '28px',
    fontWeight: 'bold' as const,
    color: INK,
    letterSpacing: '0.15em',
    margin: '0 0 24px',
    textAlign: 'center' as const,
  },
}
