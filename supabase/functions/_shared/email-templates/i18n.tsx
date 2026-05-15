export type EmailLang = 'it' | 'en' | 'de' | 'es' | 'fr'

export const EMAIL_LANGS: EmailLang[] = ['it', 'en', 'de', 'es', 'fr']

export function normalizeLang(input: unknown): EmailLang {
  if (typeof input !== 'string') return 'it'
  const code = input.toLowerCase().slice(0, 2) as EmailLang
  return (EMAIL_LANGS as string[]).includes(code) ? code : 'it'
}

type Dict = Record<EmailLang, string>

export const SUBJECTS: Record<string, Dict> = {
  signup: {
    it: 'Conferma la tua email',
    en: 'Confirm your email',
    de: 'Bestätige deine E-Mail',
    es: 'Confirma tu correo electrónico',
    fr: 'Confirme ton e-mail',
  },
  invite: {
    it: 'Sei stato invitato',
    en: "You've been invited",
    de: 'Du wurdest eingeladen',
    es: 'Has sido invitado',
    fr: 'Tu as été invité',
  },
  magiclink: {
    it: 'Il tuo link di accesso',
    en: 'Your login link',
    de: 'Dein Anmeldelink',
    es: 'Tu enlace de acceso',
    fr: 'Ton lien de connexion',
  },
  recovery: {
    it: 'Reimposta la tua password',
    en: 'Reset your password',
    de: 'Passwort zurücksetzen',
    es: 'Restablece tu contraseña',
    fr: 'Réinitialise ton mot de passe',
  },
  email_change: {
    it: 'Conferma la nuova email',
    en: 'Confirm your new email',
    de: 'Neue E-Mail bestätigen',
    es: 'Confirma tu nuevo correo',
    fr: 'Confirme ta nouvelle adresse',
  },
  reauthentication: {
    it: 'Il tuo codice di verifica',
    en: 'Your verification code',
    de: 'Dein Bestätigungscode',
    es: 'Tu código de verificación',
    fr: 'Ton code de vérification',
  },
}

export const T = {
  signup: {
    heading: { it: 'Conferma la tua email', en: 'Confirm your email', de: 'Bestätige deine E-Mail', es: 'Confirma tu correo', fr: 'Confirme ton e-mail' } as Dict,
    intro1: { it: 'Grazie per esserti iscritto a', en: 'Thanks for signing up for', de: 'Danke für deine Registrierung bei', es: 'Gracias por registrarte en', fr: 'Merci de t’être inscrit sur' } as Dict,
    intro2: { it: '! Inizia a dare nuova vita agli oggetti vicino a te.', en: '! Start giving new life to items near you.', de: '! Gib Dingen in deiner Nähe ein zweites Leben.', es: '! Empieza a dar nueva vida a los objetos cerca de ti.', fr: '! Commence à donner une nouvelle vie aux objets près de toi.' } as Dict,
    confirmIntro: { it: 'Inserisci questo codice nell’app per confermare', en: 'Enter this code in the app to confirm', de: 'Gib diesen Code in der App ein, um zu bestätigen', es: 'Introduce este código en la app para confirmar', fr: 'Entre ce code dans l’app pour confirmer' } as Dict,
    confirmTail: { it: 'il tuo indirizzo email:', en: 'your email address:', de: 'deine E-Mail-Adresse:', es: 'tu dirección de correo:', fr: 'ton adresse e-mail :' } as Dict,
    orLink: { it: 'In alternativa, clicca qui sotto:', en: 'Alternatively, click below:', de: 'Alternativ, klicke unten:', es: 'Alternativamente, haz clic abajo:', fr: 'Ou clique ci-dessous :' } as Dict,
    cta: { it: 'Conferma email', en: 'Confirm email', de: 'E-Mail bestätigen', es: 'Confirmar correo', fr: 'Confirmer l’e-mail' } as Dict,
    footer: { it: 'Se non hai creato un account, puoi ignorare questa email.', en: "If you didn't create an account, you can safely ignore this email.", de: 'Wenn du kein Konto erstellt hast, kannst du diese E-Mail ignorieren.', es: 'Si no creaste una cuenta, puedes ignorar este correo.', fr: 'Si tu n’as pas créé de compte, ignore cet e-mail.' } as Dict,
  },
  magiclink: {
    heading: { it: 'Il tuo link di accesso', en: 'Your login link', de: 'Dein Anmeldelink', es: 'Tu enlace de acceso', fr: 'Ton lien de connexion' } as Dict,
    body: { it: 'Clicca il pulsante qui sotto per accedere a {site}. Il link scadrà a breve.', en: 'Click the button below to log in to {site}. This link will expire shortly.', de: 'Klicke unten, um dich bei {site} anzumelden. Der Link läuft bald ab.', es: 'Haz clic abajo para iniciar sesión en {site}. El enlace caducará pronto.', fr: 'Clique ci-dessous pour te connecter à {site}. Le lien expirera bientôt.' } as Dict,
    cta: { it: 'Accedi', en: 'Log in', de: 'Anmelden', es: 'Acceder', fr: 'Se connecter' } as Dict,
    footer: { it: 'Se non hai richiesto questo link, puoi ignorare questa email.', en: "If you didn't request this link, you can safely ignore this email.", de: 'Wenn du diesen Link nicht angefordert hast, ignoriere die E-Mail.', es: 'Si no solicitaste este enlace, puedes ignorar este correo.', fr: 'Si tu n’as pas demandé ce lien, ignore cet e-mail.' } as Dict,
  },
  recovery: {
    heading: { it: 'Reimposta la password', en: 'Reset your password', de: 'Passwort zurücksetzen', es: 'Restablece tu contraseña', fr: 'Réinitialise ton mot de passe' } as Dict,
    body: { it: 'Abbiamo ricevuto una richiesta di reimpostazione della password per {site}. Clicca il pulsante qui sotto per scegliere una nuova password.', en: 'We received a request to reset your password for {site}. Click the button below to choose a new password.', de: 'Wir haben eine Anfrage zum Zurücksetzen deines Passworts für {site} erhalten. Klicke unten, um ein neues Passwort zu wählen.', es: 'Recibimos una solicitud para restablecer tu contraseña en {site}. Haz clic abajo para elegir una nueva.', fr: 'Nous avons reçu une demande de réinitialisation de mot de passe pour {site}. Clique ci-dessous pour en choisir un nouveau.' } as Dict,
    cta: { it: 'Reimposta password', en: 'Reset password', de: 'Passwort zurücksetzen', es: 'Restablecer contraseña', fr: 'Réinitialiser le mot de passe' } as Dict,
    footer: { it: 'Se non hai richiesto la reimpostazione, puoi ignorare questa email. La tua password non verrà modificata.', en: "If you didn't request a password reset, you can safely ignore this email. Your password won't be changed.", de: 'Wenn du das nicht angefordert hast, ignoriere die E-Mail. Dein Passwort bleibt unverändert.', es: 'Si no lo solicitaste, ignora este correo. Tu contraseña no cambiará.', fr: 'Si tu n’as rien demandé, ignore cet e-mail. Ton mot de passe restera inchangé.' } as Dict,
  },
  invite: {
    heading: { it: 'Sei stato invitato', en: "You've been invited", de: 'Du wurdest eingeladen', es: 'Has sido invitado', fr: 'Tu as été invité' } as Dict,
    body1: { it: 'Sei stato invitato a unirti a', en: "You've been invited to join", de: 'Du wurdest eingeladen, beizutreten:', es: 'Te han invitado a unirte a', fr: 'Tu as été invité à rejoindre' } as Dict,
    body2: { it: '. Clicca il pulsante qui sotto per accettare e creare il tuo account.', en: '. Click the button below to accept the invitation and create your account.', de: '. Klicke unten, um die Einladung anzunehmen und ein Konto zu erstellen.', es: '. Haz clic abajo para aceptar la invitación y crear tu cuenta.', fr: '. Clique ci-dessous pour accepter l’invitation et créer ton compte.' } as Dict,
    cta: { it: 'Accetta invito', en: 'Accept invitation', de: 'Einladung annehmen', es: 'Aceptar invitación', fr: 'Accepter l’invitation' } as Dict,
    footer: { it: 'Se non ti aspettavi questo invito, puoi ignorare questa email.', en: "If you weren't expecting this invitation, you can safely ignore this email.", de: 'Wenn du diese Einladung nicht erwartet hast, ignoriere die E-Mail.', es: 'Si no esperabas esta invitación, puedes ignorar este correo.', fr: 'Si tu n’attendais pas cette invitation, ignore cet e-mail.' } as Dict,
  },
  email_change: {
    heading: { it: 'Conferma il cambio email', en: 'Confirm your email change', de: 'E-Mail-Änderung bestätigen', es: 'Confirma el cambio de correo', fr: 'Confirme le changement d’e-mail' } as Dict,
    body1: { it: 'Hai richiesto di cambiare l’indirizzo email per {site} da', en: 'You requested to change your email address for {site} from', de: 'Du hast eine Änderung deiner E-Mail-Adresse für {site} angefordert von', es: 'Has solicitado cambiar tu correo en {site} de', fr: 'Tu as demandé à changer ton adresse e-mail pour {site} de' } as Dict,
    bodyTo: { it: 'a', en: 'to', de: 'zu', es: 'a', fr: 'à' } as Dict,
    body2: { it: 'Clicca il pulsante qui sotto per confermare il cambio:', en: 'Click the button below to confirm this change:', de: 'Klicke unten, um die Änderung zu bestätigen:', es: 'Haz clic abajo para confirmar el cambio:', fr: 'Clique ci-dessous pour confirmer le changement :' } as Dict,
    cta: { it: 'Conferma cambio email', en: 'Confirm email change', de: 'Änderung bestätigen', es: 'Confirmar cambio', fr: 'Confirmer le changement' } as Dict,
    footer: { it: 'Se non hai richiesto questo cambio, metti subito al sicuro il tuo account.', en: "If you didn't request this change, please secure your account immediately.", de: 'Wenn du das nicht angefordert hast, sichere dein Konto sofort.', es: 'Si no lo solicitaste, protege tu cuenta de inmediato.', fr: 'Si tu n’as pas demandé ce changement, sécurise ton compte immédiatement.' } as Dict,
  },
  reauthentication: {
    heading: { it: 'Conferma la tua identità', en: 'Confirm your identity', de: 'Bestätige deine Identität', es: 'Confirma tu identidad', fr: 'Confirme ton identité' } as Dict,
    body: { it: 'Usa il codice qui sotto per confermare la tua identità:', en: 'Use the code below to confirm your identity:', de: 'Verwende den Code unten, um deine Identität zu bestätigen:', es: 'Usa el código de abajo para confirmar tu identidad:', fr: 'Utilise le code ci-dessous pour confirmer ton identité :' } as Dict,
    footer: { it: 'Il codice scadrà a breve. Se non hai richiesto questa operazione, puoi ignorare questa email.', en: "This code will expire shortly. If you didn't request this, you can safely ignore this email.", de: 'Der Code läuft bald ab. Wenn du das nicht angefordert hast, ignoriere die E-Mail.', es: 'El código caducará pronto. Si no lo solicitaste, ignora este correo.', fr: 'Le code expirera bientôt. Si tu n’as rien demandé, ignore cet e-mail.' } as Dict,
  },
}

export function tr(dict: Dict, lang: EmailLang): string {
  return dict[lang] ?? dict.it
}
