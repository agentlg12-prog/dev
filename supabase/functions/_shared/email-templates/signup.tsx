/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Link, Preview, Text } from 'npm:@react-email/components@0.0.22'
import { T, tr, normalizeLang, type EmailLang } from './i18n.tsx'
import { styles as s } from './_styles.ts'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
  token?: string
  lang?: EmailLang | string
}

export const SignupEmail = ({ siteName, siteUrl, recipient, confirmationUrl, token, lang }: SignupEmailProps) => {
  const L = normalizeLang(lang)
  return (
    <Html lang={L} dir="ltr">
      <Head />
      <Preview>{tr(T.signup.heading, L)} — {siteName}</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Heading style={s.brand}>RE-TOKEN<span style={s.brandDot}>.</span></Heading>
          <Heading style={s.h1}>{tr(T.signup.heading, L)}</Heading>
          <Text style={s.text}>
            {tr(T.signup.intro1, L)}{' '}
            <Link href={siteUrl} style={s.link}><strong>{siteName}</strong></Link>
            {tr(T.signup.intro2, L)}
          </Text>
          <Text style={s.text}>
            {tr(T.signup.confirmIntro, L)} (
            <Link href={`mailto:${recipient}`} style={s.link}>{recipient}</Link>
            ) {tr(T.signup.confirmTail, L)}
          </Text>
          {token ? <Text style={s.code}>{token}</Text> : null}
          {confirmationUrl ? (
            <>
              <Text style={s.text}>{tr(T.signup.orLink, L)}</Text>
              <Button style={s.button} href={confirmationUrl}>{tr(T.signup.cta, L)}</Button>
            </>
          ) : null}
          <Text style={s.footer}>{tr(T.signup.footer, L)}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export default SignupEmail
