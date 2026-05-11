/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Heading, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'
import { T, tr, normalizeLang, type EmailLang } from './i18n.tsx'
import { styles as s } from './_styles.ts'

interface Props { token: string; lang?: EmailLang | string }

export const ReauthenticationEmail = ({ token, lang }: Props) => {
  const L = normalizeLang(lang)
  return (
    <Html lang={L} dir="ltr">
      <Head />
      <Preview>{tr(T.reauthentication.heading, L)}</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Heading style={s.brand}>RE-TOKEN<span style={s.brandDot}>.</span></Heading>
          <Heading style={s.h1}>{tr(T.reauthentication.heading, L)}</Heading>
          <Text style={s.text}>{tr(T.reauthentication.body, L)}</Text>
          <Text style={s.code}>{token}</Text>
          <Text style={s.footer}>{tr(T.reauthentication.footer, L)}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export default ReauthenticationEmail
