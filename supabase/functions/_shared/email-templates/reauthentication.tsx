/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Heading, Section, Text } from 'npm:@react-email/components@0.0.22'
import { T, tr, normalizeLang, type EmailLang } from './i18n.tsx'
import { styles as s } from './_styles.ts'
import { EmailLayout } from './_layout.tsx'

interface Props { token: string; lang?: EmailLang | string }

export const ReauthenticationEmail = ({ token, lang }: Props) => {
  const L = normalizeLang(lang)
  return (
    <EmailLayout preview={tr(T.reauthentication.heading, L)} lang={L} footerNote="© RE-TOKEN">
      <Heading style={s.h1}>{tr(T.reauthentication.heading, L)}</Heading>
      <Text style={s.text}>{tr(T.reauthentication.body, L)}</Text>
      <Text style={s.code}>{token}</Text>
      <Section style={s.divider} />
      <Text style={s.footer}>{tr(T.reauthentication.footer, L)}</Text>
    </EmailLayout>
  )
}

export default ReauthenticationEmail
