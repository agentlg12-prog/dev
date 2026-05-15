/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Button, Heading, Section, Text } from 'npm:@react-email/components@0.0.22'
import { T, tr, normalizeLang, type EmailLang } from './i18n.tsx'
import { styles as s } from './_styles.ts'
import { EmailLayout } from './_layout.tsx'

interface Props { siteName: string; confirmationUrl: string; lang?: EmailLang | string }

export const MagicLinkEmail = ({ siteName, confirmationUrl, lang }: Props) => {
  const L = normalizeLang(lang)
  return (
    <EmailLayout preview={`${tr(T.magiclink.heading, L)} — ${siteName}`} lang={L} footerNote={`© ${siteName}`}>
      <Heading style={s.h1}>{tr(T.magiclink.heading, L)}</Heading>
      <Text style={s.text}>{tr(T.magiclink.body, L).replace('{site}', siteName)}</Text>
      <Section style={s.buttonWrap}>
        <Button style={s.button} href={confirmationUrl}>{tr(T.magiclink.cta, L)}</Button>
      </Section>
      <Section style={s.divider} />
      <Text style={s.footer}>{tr(T.magiclink.footer, L)}</Text>
    </EmailLayout>
  )
}

export default MagicLinkEmail
