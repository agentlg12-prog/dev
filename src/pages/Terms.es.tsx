import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";
import { useI18n } from "@/i18n/I18nContext";

// Términos de Servicio — Español (DSA art. 14 + protección del consumidor para Key/Premium)
// ⚠️ ANTES DEL LANZAMIENTO: validar por un abogado y completar [POR COMPLETAR].
const LEGAL_ENTITY = "[POR COMPLETAR: razón social y dirección del titular]";
const CONTACT_EMAIL = "support@re-key.app";
const LAST_UPDATED = "5 de junio de 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const TermsES = () => {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Volver al inicio
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Términos de Servicio</h1>
          <p className="text-sm text-muted-foreground mt-1">Última actualización: {LAST_UPDATED}</p>
        </div>

        <Section title="1. El servicio y el titular">
          <p>
            RE-KEY es una plataforma que permite a los usuarios regalar y recoger objetos entre particulares. El servicio es
            titular de {LEGAL_ENTITY}. Para contactos:{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="2. Cuenta y edad mínima">
          <p>
            Para usar RE-KEY debes crear una cuenta y tener al menos la edad de consentimiento digital prevista en tu país
            (14 años en Italia y España, 15 en Francia, 16 en Alemania, 13 en el Reino Unido). Eres responsable de la
            veracidad de los datos proporcionados y de la seguridad de tu acceso.
          </p>
        </Section>

        <Section title="3. Reglas sobre contenidos y moderación">
          <p>
            Está publicar contenidos ilegales o inapropiados, incluyendo (a título ejemplificativo) armas, drogas, bienes
            robados o falsificados, materiales peligrosos, contenidos para adultos, contenidos de odio o datos personales de
            terceros. Los anuncios y mensajes están sujetos a <strong>moderación automática mediante inteligencia
            artificial</strong> y pueden ser bloqueados. Podemos eliminar contenidos, restringir o suspender cuentas que
            violen estos términos.
          </p>
        </Section>

        <Section title="4. Motivación de las decisiones y reclamaciones">
          <p>
            Cuando bloqueamos un contenido o restringimos una cuenta proporcionamos una motivación. Puedes solicitar la
            revisión de la decisión, con intervención humana, a través de la sección{" "}
            <Link to="/appeals" className="underline hover:text-foreground">Recursos</Link>.
            También puedes denunciar contenidos que consideres ilegales escribiendo a{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="5. Keys">
          <p>
            {t("terms.key_internal_currency")}{" "}
            {t("terms.key_closed_loop")}{" "}
            {t("terms.key_no_cash_out")}{" "}
            {t("terms.key_returned_on_fail")}
          </p>
          <p>
            Las Keys se compran en euros a través de Stripe. Antes de la compra se muestran el precio total, la cantidad y
            las condiciones. Al tratarse de contenido digital suministrado inmediatamente, al consentir la ejecución inmediata
            <strong>pierdes el derecho de desistimiento de 14 días</strong> sobre las Keys ya utilizadas.
          </p>
        </Section>

        <Section title="6. Suscripción Premium">
          <p>
            La suscripción Premium cuesta 4,99 €/mes y <strong>se renueva automáticamente</strong> cada mes hasta que se
            cancela. Puedes cancelar en cualquier momento desde el portal de gestión de suscripciones: la cancelación surte
            efecto al final del periodo ya pagado. El precio y la fecha de renovación se indican en la app.
          </p>
        </Section>

        <Section title="7. Clasificación y premios">
          <p>
            La clasificación mensual otorga premios en Keys en función del mérito (calidad y cantidad de intercambios
            completados). El reglamento de la clasificación, con criterios, periodo y premios, está disponible en la app. La
            participación no requiere la compra de Keys.
          </p>
        </Section>

        <Section title="8. Responsabilidad">
          <p>
            RE-KEY pone en contacto a los usuarios pero no es parte de los intercambios entre ellos y no garantiza el estado
            de los objetos. Los intercambios se realizan bajo la responsabilidad de los usuarios implicados, que se
            comprometen a comportarse de forma lícita y correcta.
          </p>
        </Section>

        <Section title="9. Ley aplicable y cambios">
          <p>
            Salvo normas imperativas de protección del consumidor, los presentes términos se rigen por la ley italiana.
            Podemos actualizar estos términos: en caso de cambios sustanciales te avisaremos en la app.
          </p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          Vea también la <Link to="/privacy" className="underline hover:text-foreground">Política de privacidad</Link>.
        </p>
      </main>
    </div>
  );
};

export default TermsES;
