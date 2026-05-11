/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
}

export const RecoveryEmail = ({
  siteName,
  confirmationUrl,
}: RecoveryEmailProps) => (
  <Html lang="it" dir="ltr">
    <Head />
    <Preview>Reimposta la tua password per {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={brand}>RE-TOKEN<span style={brandDot}>.</span></Heading>
        <Heading style={h1}>Reimposta la password</Heading>
        <Text style={text}>
          Abbiamo ricevuto una richiesta di reimpostazione della password per
          {' '}{siteName}. Clicca il pulsante qui sotto per scegliere una nuova
          password.
        </Text>
        <Button style={button} href={confirmationUrl}>
          Reimposta password
        </Button>
        <Text style={footer}>
          Se non hai richiesto la reimpostazione, puoi ignorare questa email.
          La tua password non verrà modificata.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default RecoveryEmail

const main = { backgroundColor: '#ffffff', fontFamily: '"Space Grotesk", -apple-system, Helvetica, Arial, sans-serif' }
const container = { padding: '32px 28px', maxWidth: '480px' }
const brand = { fontSize: '20px', fontWeight: 'bold' as const, color: 'hsl(220, 9%, 13%)', margin: '0 0 32px', letterSpacing: '-0.02em' }
const brandDot = { color: 'hsl(43, 74%, 49%)' }
const h1 = { fontSize: '24px', fontWeight: 'bold' as const, color: 'hsl(220, 9%, 13%)', margin: '0 0 20px', letterSpacing: '-0.01em' }
const text = { fontSize: '15px', color: 'hsl(220, 9%, 46%)', lineHeight: '1.6', margin: '0 0 25px' }
const button = { backgroundColor: 'hsl(43, 74%, 49%)', color: '#ffffff', fontSize: '15px', fontWeight: '600' as const, borderRadius: '12px', padding: '14px 24px', textDecoration: 'none' }
const footer = { fontSize: '13px', color: 'hsl(220, 9%, 46%)', margin: '32px 0 0' }
