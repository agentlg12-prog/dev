/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'
import { T, tr, normalizeLang, type EmailLang } from './i18n.tsx'
import { styles as s } from './_styles.ts'

interface Props { siteName: string; confirmationUrl: string; lang?: EmailLang | string }

export const RecoveryEmail = ({ siteName, confirmationUrl, lang }: Props) => {
  const L = normalizeLang(lang)
  return (
    <Html lang={L} dir="ltr">
      <Head />
      <Preview>{tr(T.recovery.heading, L)} — {siteName}</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Heading style={s.brand}>RE-TOKEN<span style={s.brandDot}>.</span></Heading>
          <Heading style={s.h1}>{tr(T.recovery.heading, L)}</Heading>
          <Text style={s.text}>{tr(T.recovery.body, L).replace('{site}', siteName)}</Text>
          <Button style={s.button} href={confirmationUrl}>{tr(T.recovery.cta, L)}</Button>
          <Text style={s.footer}>{tr(T.recovery.footer, L)}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export default RecoveryEmail
