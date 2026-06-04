import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0'
import { SignupEmail } from '../_shared/email-templates/signup.tsx'
import { InviteEmail } from '../_shared/email-templates/invite.tsx'
import { MagicLinkEmail } from '../_shared/email-templates/magic-link.tsx'
import { RecoveryEmail } from '../_shared/email-templates/recovery.tsx'
import { EmailChangeEmail } from '../_shared/email-templates/email-change.tsx'
import { ReauthenticationEmail } from '../_shared/email-templates/reauthentication.tsx'
import { SUBJECTS, normalizeLang, tr, type EmailLang } from '../_shared/email-templates/i18n.tsx'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

// Template mapping
const EMAIL_TEMPLATES: Record<string, React.ComponentType<any>> = {
  signup: SignupEmail,
  invite: InviteEmail,
  magiclink: MagicLinkEmail,
  recovery: RecoveryEmail,
  email_change: EmailChangeEmail,
  reauthentication: ReauthenticationEmail,
}

// Try to extract a language code from common payload locations or the URL.
function detectLanguage(user: any, emailData: any): EmailLang {
  const candidates = [
    user?.user_metadata?.language,
    user?.user_metadata?.locale,
    user?.user_metadata?.lang,
    user?.raw_user_meta_data?.language,
    user?.raw_user_meta_data?.locale,
  ]
  for (const c of candidates) {
    if (typeof c === 'string' && c.length >= 2) return normalizeLang(c)
  }
  // Fallback: parse `?lang=xx` from redirect_to URL
  const redirectTo = emailData?.redirect_to
  if (typeof redirectTo === 'string') {
    try {
      const u = new URL(redirectTo)
      const qLang = u.searchParams.get('lang')
        || u.searchParams.get('locale')
        || u.searchParams.get('language')
      if (qLang) return normalizeLang(qLang)
    } catch { /* ignore */ }
  }
  return 'it'
}

// Build the confirmation URL from Supabase Auth Send Email Hook data.
// Uses the Supabase verification endpoint which handles token validation
// and redirects the user to the final redirect_to URL.
function buildConfirmationUrl(emailData: any): string {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const tokenHash = emailData.token_hash || ''
  const type = emailData.email_action_type || ''
  const redirectTo = emailData.redirect_to || ''
  return `${supabaseUrl}/auth/v1/verify?token=${tokenHash}&type=${type}&redirect_to=${encodeURIComponent(redirectTo)}`
}

// Configuration
const SITE_NAME = "RE-KEY"
const ROOT_DOMAIN = "re-token.app"
const FROM_DOMAIN = "re-token.app"
const SENDER_DOMAIN = "notify.re-token.app"

// Sample data for preview mode ONLY
const SAMPLE_PROJECT_URL = `https://${ROOT_DOMAIN}`
const SAMPLE_EMAIL = "user@example.test"
const SAMPLE_DATA: Record<string, object> = {
  signup: {
    siteName: SITE_NAME,
    siteUrl: SAMPLE_PROJECT_URL,
    recipient: SAMPLE_EMAIL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  magiclink: {
    siteName: SITE_NAME,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  recovery: {
    siteName: SITE_NAME,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  invite: {
    siteName: SITE_NAME,
    siteUrl: SAMPLE_PROJECT_URL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  email_change: {
    siteName: SITE_NAME,
    oldEmail: SAMPLE_EMAIL,
    email: SAMPLE_EMAIL,
    newEmail: SAMPLE_EMAIL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  reauthentication: {
    token: '123456',
  },
}

// Preview endpoint handler - returns rendered HTML without sending email
async function handlePreview(req: Request): Promise<Response> {
  const previewCorsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, content-type',
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: previewCorsHeaders })
  }

  // Authenticate preview with RESEND_API_KEY (or any admin secret)
  const apiKey = Deno.env.get('RESEND_API_KEY')
  const authHeader = req.headers.get('Authorization')
  if (!apiKey || authHeader !== `Bearer ${apiKey}`) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  let type: string
  try {
    const body = await req.json()
    type = body.type
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON in request body' }), {
      status: 400,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const EmailTemplate = EMAIL_TEMPLATES[type]
  if (!EmailTemplate) {
    return new Response(JSON.stringify({ error: `Unknown email type: ${type}` }), {
      status: 400,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const sampleData = SAMPLE_DATA[type] || {}
  const url = new URL(req.url)
  const previewLang = normalizeLang(url.searchParams.get('lang'))
  const html = await renderAsync(React.createElement(EmailTemplate, { ...sampleData, lang: previewLang }))

  return new Response(html, {
    status: 200,
    headers: { ...previewCorsHeaders, 'Content-Type': 'text/html; charset=utf-8' },
  })
}

// Main hook handler — receives Supabase Auth Send Email Hook payload.
// Payload format: { user: {...}, email_data: { token, token_hash, redirect_to, email_action_type, site_url } }
async function handleHook(req: Request): Promise<Response> {
  // Verify the Standard Webhooks signature sent by the Supabase Send Email Hook.
  // The secret is configured in Supabase Auth → Hooks → Send Email, stored here
  // as SEND_EMAIL_HOOK_SECRET (format "v1,whsec_<base64>"; the lib wants the base64).
  const hookSecret = Deno.env.get('SEND_EMAIL_HOOK_SECRET')
  if (!hookSecret) {
    console.error('SEND_EMAIL_HOOK_SECRET not configured')
    return new Response(JSON.stringify({ error: 'Server configuration error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const rawBody = await req.text()
  let body: any
  try {
    const wh = new Webhook(hookSecret.replace('v1,whsec_', ''))
    body = wh.verify(rawBody, {
      'webhook-id': req.headers.get('webhook-id') ?? '',
      'webhook-timestamp': req.headers.get('webhook-timestamp') ?? '',
      'webhook-signature': req.headers.get('webhook-signature') ?? '',
    })
  } catch (err) {
    console.error('Webhook signature verification failed', { error: err instanceof Error ? err.message : String(err) })
    return new Response(JSON.stringify({ error: 'Invalid signature' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const user = body.user
  const emailData = body.email_data
  if (!user?.email || !emailData?.email_action_type) {
    console.error('Invalid hook payload', { hasUser: !!user, hasEmailData: !!emailData })
    return new Response(JSON.stringify({ error: 'Invalid payload' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const emailType = emailData.email_action_type
  console.log('Received auth email hook', { emailType, email: user.email })

  const EmailTemplate = EMAIL_TEMPLATES[emailType]
  if (!EmailTemplate) {
    console.error('Unknown email type', { emailType })
    return new Response(JSON.stringify({ error: `Unknown email type: ${emailType}` }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const lang = detectLanguage(user, emailData)
  const confirmationUrl = buildConfirmationUrl(emailData)

  // Build template props
  const templateProps = {
    siteName: SITE_NAME,
    siteUrl: `https://${ROOT_DOMAIN}`,
    recipient: user.email,
    confirmationUrl,
    token: emailData.token, // OTP token for reauthentication
    email: user.email,
    oldEmail: user.email, // for email_change: current email
    newEmail: emailData.new_email || user.new_email,
    lang,
  }

  // Render React Email to HTML and plain text
  const html = await renderAsync(React.createElement(EmailTemplate, templateProps))
  const text = await renderAsync(React.createElement(EmailTemplate, templateProps), {
    plainText: true,
  })

  const subject = SUBJECTS[emailType] ? tr(SUBJECTS[emailType], lang) : 'Notification'

  // Send the auth email synchronously via Resend. Auth emails are low-frequency
  // (one per signup/recovery), so a direct send is simpler and more reliable than
  // the queue+cron path (and needs no service_role vault secret).
  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  if (!resendApiKey) {
    console.error('RESEND_API_KEY not configured')
    return new Response(JSON.stringify({ error: 'Server configuration error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `${SITE_NAME} <noreply@${FROM_DOMAIN}>`,
      to: [user.email],
      subject,
      html,
      text,
    }),
  })

  // Best-effort observability log (table exists from email_infra migration)
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )
    await supabase.from('email_send_log').insert({
      message_id: crypto.randomUUID(),
      template_name: emailType,
      recipient_email: user.email,
      status: res.ok ? 'sent' : 'failed',
      error_message: res.ok ? null : (await res.clone().text()).slice(0, 1000),
    })
  } catch (_) { /* logging is best-effort */ }

  if (!res.ok) {
    const errText = await res.text()
    console.error('Resend send failed', { status: res.status, error: errText.slice(0, 500), emailType })
    return new Response(JSON.stringify({ error: 'Failed to send email' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  console.log('Auth email sent via Resend', { emailType, email: user.email })

  // Supabase Send Email Hook expects an empty object on success
  return new Response(
    JSON.stringify({}),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  )
}

Deno.serve(async (req) => {
  const url = new URL(req.url)

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  // Route to preview handler for /preview path
  if (url.pathname.endsWith('/preview')) {
    return handlePreview(req)
  }

  // Main hook handler
  try {
    return await handleHook(req)
  } catch (error) {
    console.error('Hook handler error:', error)
    const message = error instanceof Error ? error.message : 'Unknown error'
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
