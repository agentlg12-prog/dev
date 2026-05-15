/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Html, Preview, Section, Text } from 'npm:@react-email/components@0.0.22'
import { styles as s } from './_styles.ts'
import { normalizeLang, type EmailLang } from './i18n.tsx'

interface Props {
  preview: string
  lang?: EmailLang | string
  children: React.ReactNode
  footerNote?: string
}

export const EmailLayout = ({ preview, lang, children, footerNote }: Props) => {
  const L = normalizeLang(lang)
  return (
    <Html lang={L} dir="ltr">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Section style={s.header}>
            <Text style={s.brand}>RE-TOKEN<span style={s.brandDot}>.</span></Text>
          </Section>
          <Section style={s.body}>{children}</Section>
        </Container>
        {footerNote ? <Text style={s.outerFooter}>{footerNote}</Text> : null}
      </Body>
    </Html>
  )
}

export default EmailLayout
