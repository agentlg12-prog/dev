import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";
import { useEffect } from "react";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-3">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const SubSection = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-2 mt-4">
    <h3 className="text-base font-medium text-foreground">{title}</h3>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </div>
);

const Table = ({ headers, rows }: { headers: string[]; rows: string[][] }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm border-collapse">
      <thead>
        <tr className="border-b border-border">
          {headers.map((h, i) => (
            <th key={i} className="text-left py-2 pr-4 font-semibold text-foreground">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className="border-b border-border/50">
            {row.map((cell, j) => (
              <td key={j} className="py-2 pr-4 text-muted-foreground">{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default function DPIA_ES() {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Volver al inicio
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Evaluación de Impacto en la Protección de Datos (EIPD)</h1>
          <p className="text-sm text-muted-foreground mt-1">RE-KEY — Marketplace Zero Waste</p>
          <p className="text-xs text-muted-foreground mt-1">Versión 1.0 — 9 de junio de 2026</p>
        </div>

        <Section title="1. Introducción">
          <p>
            Esta Evaluación de Impacto en la Protección de Datos (EIPD) se realiza de conformidad con el Artículo 35 del Reglamento (UE) 2016/679 (RGPD) para las operaciones de tratamiento realizadas por la plataforma RE-KEY.
          </p>
          <p>RE-KEY es un marketplace comunitario zero-waste que permite a los usuarios regalar y recoger objetos usados. El servicio está construido como aplicación web y móvil con la siguiente arquitectura:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Frontend:</strong> React/TypeScript SPA, alojada en Cloudflare Pages</li>
            <li><strong>Backend:</strong> Supabase (PostgreSQL, Auth, Edge Functions, Storage, pg_cron)</li>
            <li><strong>Pagos:</strong> Stripe (checkout integrado, suscripciones)</li>
            <li><strong>Moderación IA:</strong> Google Gemini API</li>
            <li><strong>Geocodificación:</strong> OpenStreetMap / Photon (proxied server-side)</li>
            <li><strong>Notificaciones Push:</strong> Firebase Cloud Messaging (FCM) / Apple Push Notification Service (APNs)</li>
            <li><strong>Email:</strong> Resend (emails transaccionales)</li>
          </ul>
        </Section>

        <Section title="2. Necesidad y Proporcionalidad">
          <SubSection title="2.1 Licitud del Tratamiento (Art. 6 RGPD)">
            <Table
              headers={["Finalidad", "Base Jurídica", "Categorías de Datos"]}
              rows={[
                ["Creación y gestión de cuenta", "Ejecución del contrato (Art. 6.1.b)", "Email, nombre visible, avatar, país, idioma"],
                ["Publicación y recogida de objetos", "Ejecución del contrato (Art. 6.1.b)", "Descripciones, imágenes, ubicación, mensajes chat"],
                ["Compra de Keys y suscripción Premium", "Ejecución del contrato (Art. 6.1.b)", "ID transacción, importes, estado suscripción"],
                ["Moderación de contenidos (IA)", "Interés legítimo (Art. 6.1.f)", "Títulos, descripciones, imágenes, mensajes chat"],
                ["Geolocalización para objetos cercanos", "Consentimiento (Art. 6.1.a)", "Coordenadas GPS del dispositivo"],
                ["Notificaciones push", "Consentimiento (Art. 6.1.a)", "Tokens dispositivo, preferencias notificaciones"],
                ["Clasificación y reputación", "Ejecución del contrato (Art. 6.1.b)", "Puntos, intercambios completados, área urbana"],
                ["Prevención de fraudes y abusos", "Interés legítimo (Art. 6.1.f)", "Patrones de actividad, info dispositivo"],
                ["Cumplimiento fiscal y legal", "Obligación legal (Art. 6.1.c)", "Registros de transacciones, facturas"],
              ]}
            />
          </SubSection>
          <SubSection title="2.2 Minimización de Datos">
            <p>La plataforma aplica los principios de minimización de datos:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Datos de ubicación:</strong> las coordenadas GPS exactas nunca se exponen públicamente. Las ubicaciones de los objetos se difuminan con un offset aleatorio estable de 300–500 m.</li>
              <li><strong>Datos de pago:</strong> los datos completos de la tarjeta no son almacenados por RE-KEY. Stripe gestiona todos los datos de pago.</li>
              <li><strong>Mensajes chat:</strong> almacenados solo durante el intercambio y eliminados con la cuenta.</li>
            </ul>
          </SubSection>
        </Section>

        <Section title="3. Evaluación de Riesgos">
          <SubSection title="3.1 Actividades de Alto Riesgo">
            <Table
              headers={["Riesgo", "Descripción", "Probabilidad", "Gravedad", "Mitigación"]}
              rows={[
                ["Rastreo geolocalización", "La recopilación de coordenadas GPS precisas podría revelar movimientos y domicilio", "Media", "Alta", "Consentimiento obligatorio; coordenadas exactas nunca públicas; 300–500 m difuminado"],
                ["Moderación IA contenidos", "Procesamiento automático de contenidos con posibles falsos positivos/negativos", "Media", "Media", "Proceso de recurso humano; fail-open; todas las decisiones registradas"],
                ["Perfilado (clasificación)", "La clasificación mensual crea un perfil de reputación", "Baja", "Media", "Solo basado en actividad; sin inferencias sensibles; eliminación de cuenta disponible"],
                ["Datos de menores", "La plataforma podría ser usada por menores de la edad de consentimiento digital", "Media", "Alta", "Declaración de edad al registrarse; eliminación de datos disponible"],
                ["Transferencias extra-UE", "Datos procesados por proveedores de EE.UU. (Stripe, Google, Supabase)", "Alta", "Media", "Cláusulas Contractuales Tipo (CCT) y/o Data Privacy Framework (DPF)"],
                ["Violación de datos", "Acceso no autorizado a la base de datos de usuarios", "Baja", "Alta", "RLS en todas las tablas; acceso service-role limitado; cifrado en reposo"],
              ]}
            />
          </SubSection>
          <SubSection title="3.2 Riesgos Residuales">
            <p>Tras aplicar las medidas de mitigación, el nivel de riesgo residual se evalúa como <strong>DE BAJO A MEDIO</strong> para todas las actividades de tratamiento. El mayor riesgo residual se relaciona con las transferencias extra-UE, mitigado por salvaguardas contractuales (CCT/DPA).</p>
          </SubSection>
        </Section>

        <Section title="4. Medidas Técnicas y Organizativas">
          <SubSection title="4.1 Medidas de Seguridad">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Cifrado en tránsito:</strong> todas las comunicaciones vía HTTPS/TLS 1.3</li>
              <li><strong>Cifrado en reposo:</strong> cifrado PostgreSQL de Supabase en reposo</li>
              <li><strong>Control de acceso:</strong> Row-Level Security (RLS) en todas las tablas; acceso service-role restringido a edge functions</li>
              <li><strong>Autenticación:</strong> sin contraseña (magic link) + Google OAuth; sin almacenamiento de contraseñas</li>
              <li><strong>Seguridad API:</strong> autenticación JWT en todas las edge functions; verificación de firma webhook (Stripe HMAC)</li>
              <li><strong>Rate limiting:</strong> implementado en edge functions; gestión de cuota moderación IA</li>
              <li><strong>Registro de auditoría:</strong> todas las decisiones de moderación registradas; eventos de pago idempotentes</li>
            </ul>
          </SubSection>
          <SubSection title="4.2 Privacidad desde el Diseño">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Gestion de consentimientos:</strong> sistema de consentimiento granular con persistencia localStorage y eventos en tiempo real</li>
              <li><strong>Minimización de datos:</strong> solo se recopilan los datos necesarios; ubicación exacta nunca pública; datos de pago delegados a Stripe</li>
              <li><strong>Limitación de la finalidad:</strong> cada actividad de tratamiento mapeada a una base jurídica específica</li>
              <li><strong>Limitación del almacenamiento:</strong> limpieza automática vía pg_cron; eliminación de cuenta purga todos los datos</li>
              <li><strong>Transparencia:</strong> Política de privacidad y Términos de servicio disponibles en la app; banner de consentimiento con controles granulares</li>
            </ul>
          </SubSection>
        </Section>

        <Section title="5. Conclusiones">
          <p>La EIPD concluye que las operaciones de tratamiento realizadas por RE-KEY, con las medidas técnicas y organizativas descritas, presentan un <strong>riesgo residual de bajo a medio</strong> para los derechos y libertades de los interesados.</p>
          <p>Los principales riesgos identificados se relacionan con:</p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Tratamiento de datos de geolocalización (mitigado por consentimiento y difuminado)</li>
            <li>Moderación IA de contenidos (mitigado por recurso humano y diseño fail-open)</li>
            <li>Transferencias extra-UE (mitigado por CCT y DPA)</li>
          </ol>
          <p><strong>Recomendación:</strong> esta EIPD debe revisarse y actualizarse cuando haya cambios significativos en las actividades de tratamiento, la tecnología o la legislación aplicable.</p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          Vea también la <Link to="/privacy" className="underline hover:text-foreground">Política de privacidad</Link> y los <Link to="/terms" className="underline hover:text-foreground">Términos de Servicio</Link>.
        </p>
      </main>
    </div>
  );
}
