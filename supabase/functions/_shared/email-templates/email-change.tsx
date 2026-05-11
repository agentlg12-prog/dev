/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Link, Preview, Text } from 'npm:@react-email/components@0.0.22'
import { T, tr, normalizeLang, type EmailLang } from './i18n.tsx'
import { styles as s } from './_styles.ts'

interface Props {
  siteName: string
  oldEmail: string
  email: string
  newEmail: string
  confirmationUrl: string
  lang?: EmailLang | string
}

export const EmailChangeEmail = ({ siteName, oldEmail, newEmail, confirmationUrl, lang }: Props) => {
  const L = normalizeLang(lang)
  return (
    <Html lang={L} dir="ltr">
      <Head />
      <Preview>{tr(T.email_change.heading, L)} — {siteName}</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Heading style={s.brand}>RE-TOKEN<span style={s.brandDot}>.</span></Heading>
          <Heading style={s.h1}>{tr(T.email_change.heading, L)}</Heading>
          <Text style={s.text}>
            {tr(T.email_change.body1, L).replace('{site}', siteName)}{' '}
            <Link href={`mailto:${oldEmail}`} style={s.link}>{oldEmail}</Link>{' '}
            {tr(T.email_change.bodyTo, L)}{' '}
            <Link href={`mailto:${newEmail}`} style={s.link}>{newEmail}</Link>.
          </Text>
          <Text style={s.text}>{tr(T.email_change.body2, L)}</Text>
          <Button style={s.button} href={confirmationUrl}>{tr(T.email_change.cta, L)}</Button>
          <Text style={s.footer}>{tr(T.email_change.footer, L)}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export default EmailChangeEmail
