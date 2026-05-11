/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <Html lang="it" dir="ltr">
    <Head />
    <Preview>Il tuo codice di verifica</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={brand}>RE-TOKEN<span style={brandDot}>.</span></Heading>
        <Heading style={h1}>Conferma la tua identità</Heading>
        <Text style={text}>Usa il codice qui sotto per confermare la tua identità:</Text>
        <Text style={codeStyle}>{token}</Text>
        <Text style={footer}>
          Il codice scadrà a breve. Se non hai richiesto questa operazione,
          puoi ignorare questa email.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default ReauthenticationEmail

const main = { backgroundColor: '#ffffff', fontFamily: '"Space Grotesk", -apple-system, Helvetica, Arial, sans-serif' }
const container = { padding: '32px 28px', maxWidth: '480px' }
const brand = { fontSize: '20px', fontWeight: 'bold' as const, color: 'hsl(220, 9%, 13%)', margin: '0 0 32px', letterSpacing: '-0.02em' }
const brandDot = { color: 'hsl(43, 74%, 49%)' }
const h1 = { fontSize: '24px', fontWeight: 'bold' as const, color: 'hsl(220, 9%, 13%)', margin: '0 0 20px', letterSpacing: '-0.01em' }
const text = { fontSize: '15px', color: 'hsl(220, 9%, 46%)', lineHeight: '1.6', margin: '0 0 25px' }
const codeStyle = { fontFamily: 'ui-monospace, Menlo, Courier, monospace', fontSize: '28px', fontWeight: 'bold' as const, color: 'hsl(220, 9%, 13%)', letterSpacing: '0.15em', margin: '0 0 30px' }
const footer = { fontSize: '13px', color: 'hsl(220, 9%, 46%)', margin: '32px 0 0' }
