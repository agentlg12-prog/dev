import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";

// Política de privacidad — Español (RGPD art. 13-14)
// ⚠️ ANTES DEL LANZAMIENTO: validar por un abogado/DPO y completar los campos [POR COMPLETAR].
const LEGAL_ENTITY = "[POR COMPLETAR: razón social y dirección del responsable]";
const CONTACT_EMAIL = "privacy@re-key.app";
const LAST_UPDATED = "5 de junio de 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const PrivacyES = () => {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Volver al inicio
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Política de privacidad</h1>
          <p className="text-sm text-muted-foreground mt-1">Última actualización: {LAST_UPDATED}</p>
        </div>

        <Section title="1. Responsable del tratamiento">
          <p>
            El responsable del tratamiento de los datos personales recogidos a través de la app y el sitio web RE-KEY es {LEGAL_ENTITY}.
            Para cualquier solicitud relativa a sus datos, puede escribir a{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="2. Qué datos tratamos">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Cuenta</strong>: dirección de correo electrónico y, si accede con Google, el identificador de la cuenta de Google; nombre visible, ciudad/país, idioma, avatar.</li>
            <li><strong>Ubicación</strong>: ubicación del dispositivo (solo con su consentimiento) para mostrarle objetos cercanos; la dirección/zona indicada para los objetos que publique.</li>
            <li><strong>Objetos y actividad</strong>: anuncios publicados, objetos desbloqueados, favoritos, preguntas, puntuación de reputación y posición en la clasificación.</li>
            <li><strong>Pagos</strong>: para la compra de Keys y la suscripción Premium, los datos de pago son gestionados por Stripe; nosotros almacenamos identificadores de transacción/cliente, importes y estado, no los datos completos de la tarjeta.</li>
            <li><strong>Comunicaciones</strong>: mensajes de chat intercambiados con la otra parte de un intercambio.</li>
            <li><strong>Moderación</strong>: textos e imágenes de anuncios y mensajes analizados para la moderación, y el resultado de la decisión.</li>
            <li><strong>Notificaciones</strong>: tokens del dispositivo para notificaciones push (si da su consentimiento) y preferencias de correo.</li>
            <li><strong>Datos técnicos</strong>: datos estrictamente necesarios para el funcionamiento (sesión de acceso, idioma, tema, preferencias de consentimiento).</li>
          </ul>
        </Section>

        <Section title="3. Finalidades y bases jurídicas">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Prestación del servicio</strong> (cuenta, intercambios, pagos, suscripción) — ejecución del contrato, art. 6.1.b RGPD.</li>
            <li><strong>Geolocalización precisa, notificaciones push, almacenamiento no esencial</strong> — consentimiento, art. 6.1.a RGPD (revocable en cualquier momento).</li>
            <li><strong>Antifraude, antiabuso y moderación de contenidos</strong> — interés legítimo, art. 6.1.f RGPD.</li>
            <li><strong>Obligaciones fiscales y solicitudes de autoridades</strong> — obligación legal, art. 6.1.c RGPD.</li>
          </ul>
        </Section>

        <Section title="4. Destinatarios y encargados del tratamiento">
          <p>Para prestar el servicio contamos con proveedores que tratan datos por nuestra cuenta:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Supabase</strong> — base de datos, autenticación, almacenamiento y funciones de la aplicación.</li>
            <li><strong>Stripe</strong> — procesamiento de pagos y suscripciones.</li>
            <li><strong>Google (Gemini)</strong> — moderación automática de contenidos.</li>
            <li><strong>OpenStreetMap / servicios de geocodificación</strong> — conversión de direcciones en coordenadas para el mapa.</li>
            <li><strong>Apple / Google</strong> — enrutamiento de notificaciones push (APNs/FCM).</li>
          </ul>
        </Section>

        <Section title="5. Transferencias extracomunitarias">
          <p>
            Algunos proveedores (p. ej. Stripe, Google) pueden tratar datos fuera de la Unión Europea. En tales casos,
            la transferencia se realiza sobre la base de garantías adecuadas (Cláusulas Contractuales Tipo y/o Data Privacy
            Framework). Puede solicitar más detalles a los contactos indicados arriba.
          </p>
        </Section>

        <Section title="6. Plazos de conservación">
          <p>
            Conservamos los datos durante el tiempo necesario para los fines para los que fueron recogidos: los datos de la
            cuenta mientras el perfil permanece activo; los mensajes y registros de moderación durante el periodo necesario
            para la seguridad del servicio y el cumplimiento; los datos de pago por obligaciones fiscales. Al eliminar la
            cuenta, sus datos se eliminan, salvo que la ley nos obligue a conservarlos.
          </p>
        </Section>

        <Section title="7. Moderación automatizada de contenidos">
          <p>
            Los anuncios y mensajes son analizados por un sistema de inteligencia artificial para detectar contenidos
            ilegales o inapropiados y pueden ser bloqueados automáticamente. Tiene derecho a obtener intervención humana,
            expresar su opinión y recurrir la decisión a través de la sección <strong>Recursos</strong>.
          </p>
        </Section>

        <Section title="8. Menores">
          <p>
            El servicio no está dirigido a menores de la edad de consentimiento digital prevista en su país (14 años en Italia
            y España, 15 en Francia, 16 en Alemania, 13 en el Reino Unido). Quien no alcance dicha edad no debe registrarse.
          </p>
        </Section>

        <Section title="9. Sus derechos">
          <p>
            Tiene derecho de acceso, rectificación, supresión, limitación, oposición y portabilidad, y a retirar el
            consentimiento en cualquier momento. Puede eliminar su cuenta y todos los datos asociados desde la sección
            Perfil, o escribirnos a <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
            También tiene derecho a presentar una reclamación ante la autoridad de control competente (en España, la Agencia
            Española de Protección de Datos).
          </p>
        </Section>

        <Section title="10. Cambios en esta política">
          <p>
            Podemos actualizar esta política periódicamente. En caso de cambios sustanciales le informaremos a través de la
            app. La fecha arriba indicada es la última actualización.
          </p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          Vea también los <Link to="/terms" className="underline hover:text-foreground">Términos de Servicio</Link>.
        </p>
      </main>
    </div>
  );
};

export default PrivacyES;
