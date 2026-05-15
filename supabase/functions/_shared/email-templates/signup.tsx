/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Button, Heading, Link, Section, Text } from 'npm:@react-email/components@0.0.22'
import { T, tr, normalizeLang, type EmailLang } from './i18n.tsx'
import { styles as s } from './_styles.ts'
import { EmailLayout } from './_layout.tsx'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
  lang?: EmailLang | string
}

export const SignupEmail = ({ siteName, siteUrl, recipient, confirmationUrl, lang }: SignupEmailProps) => {
  const L = normalizeLang(lang)
  return (
    <EmailLayout preview={`${tr(T.signup.heading, L)} — ${siteName}`} lang={L} footerNote={`© ${siteName}`}>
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
      <Section style={s.buttonWrap}>
        <Button style={s.button} href={confirmationUrl}>{tr(T.signup.cta, L)}</Button>
      </Section>
      <Section style={s.divider} />
      <Text style={s.footer}>{tr(T.signup.footer, L)}</Text>
    </EmailLayout>
  )
}

export default SignupEmail
