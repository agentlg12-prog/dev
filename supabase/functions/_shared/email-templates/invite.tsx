/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Link, Preview, Text } from 'npm:@react-email/components@0.0.22'
import { T, tr, normalizeLang, type EmailLang } from './i18n.tsx'
import { styles as s } from './_styles.ts'

interface Props { siteName: string; siteUrl: string; confirmationUrl: string; lang?: EmailLang | string }

export const InviteEmail = ({ siteName, siteUrl, confirmationUrl, lang }: Props) => {
  const L = normalizeLang(lang)
  return (
    <Html lang={L} dir="ltr">
      <Head />
      <Preview>{tr(T.invite.heading, L)} — {siteName}</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Heading style={s.brand}>RE-TOKEN<span style={s.brandDot}>.</span></Heading>
          <Heading style={s.h1}>{tr(T.invite.heading, L)}</Heading>
          <Text style={s.text}>
            {tr(T.invite.body1, L)}{' '}
            <Link href={siteUrl} style={s.link}><strong>{siteName}</strong></Link>
            {tr(T.invite.body2, L)}
          </Text>
          <Button style={s.button} href={confirmationUrl}>{tr(T.invite.cta, L)}</Button>
          <Text style={s.footer}>{tr(T.invite.footer, L)}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export default InviteEmail
