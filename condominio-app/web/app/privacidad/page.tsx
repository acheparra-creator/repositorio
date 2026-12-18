import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Aviso de privacidad · Cumbres Residencial" };

// Describe lo que la app guarda de verdad. Si cambia lo que se guarda, cambia este texto.
const ACTUALIZADO = "16 de diciembre de 2026";

export default function Privacidad() {
  const responsable = process.env.AVISO_RESPONSABLE || "la administración del condominio";
  const contacto = process.env.AVISO_CONTACTO;
  return (
    <main className="mx-auto max-w-[720px] space-y-5 p-5 text-[18px] leading-relaxed">
      <Link href="/" className="btn btn-ghost -ml-3 px-3">‹ Volver</Link>
      <h1 className="text-[28px] font-bold">Aviso de privacidad</h1>
      <p className="text-text-muted">Actualizado el {ACTUALIZADO}</p>

      <section className="space-y-2">
        <h2 className="text-[22px] font-bold">Quién es responsable</h2>
        <p>{responsable} es responsable de tus datos en esta app.
          {contacto ? <> Para cualquier duda o solicitud escribe a <a className="font-bold underline" href={`mailto:${contacto}`}>{contacto}</a>.</> : " Pide el correo de contacto a la administración."}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-[22px] font-bold">Qué datos guardamos</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>De residentes: nombre, correo, teléfono (si lo das), casa y si eres titular, familiar, encargado o inquilino.</li>
          <li>De visitas y trabajadores: el nombre y motivo que escribe el residente, los días y horas del pase y, para trabajadores, una foto de su cara.</li>
          <li>Bitácora de la caseta: quién entró, a qué casa, fecha, hora y si se permitió o no.</li>
          <li>Pagos: cargos, pagos, comprobantes que subes y el saldo de cada casa.</li>
          <li>Reportes, mensajes y fotos que envías; reservas de áreas comunes; avisos que leíste.</li>
          <li>Alertas de pánico: casa, persona y hora.</li>
          <li>Si activas los avisos, una dirección técnica que da tu navegador para mandarte notificaciones. No es tu número de teléfono.</li>
        </ul>
        <p>No pedimos datos sensibles (salud, religión, origen, etc.), ni datos bancarios: los pagos se hacen fuera de la app.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-[22px] font-bold">Para qué los usamos</h2>
        <p>Solo para la seguridad y la administración del condominio: controlar accesos, atender emergencias, llevar cuotas y pagos, publicar avisos, atender reportes y apartar áreas comunes.
          No los usamos para publicidad, no los vendemos y no hacemos perfiles.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-[22px] font-bold">Quién los ve</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>Las personas de tu casa ven lo de tu casa: pases, pagos, reportes y quién vive ahí.</li>
          <li>La administración y el comité ven pagos, reportes y el padrón.</li>
          <li>La caseta ve los pases, la bitácora y los nombres necesarios para dejar entrar.</li>
          <li>Si alguien activa el botón de pánico, los vecinos y la caseta ven qué casa lo activó.</li>
          <li>La página de ingresos y gastos muestra totales del condominio, sin datos de residentes.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-[22px] font-bold">Servicios que usamos</h2>
        <p>Estas empresas guardan o mueven datos por cuenta del condominio, solo para que la app funcione. Sus servidores pueden estar fuera de México.</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>Supabase: base de datos y envío del código de entrada por correo.</li>
          <li>Vercel: hospeda la app.</li>
          <li>El servicio de notificaciones de tu teléfono o navegador (Google, Apple, Mozilla o Microsoft): entrega los avisos. El contenido va cifrado.</li>
        </ul>
        <p>La app usa una sola cookie, necesaria para mantener tu sesión. No usa cookies de publicidad ni de analítica.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-[22px] font-bold">Cuánto tiempo</h2>
        <p>Mientras vivas o trabajes en el condominio. Si te dan de baja, tu cuenta queda inactiva y ya no puedes entrar.
          La bitácora de accesos y los registros de pagos se conservan como respaldo del condominio.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-[22px] font-bold">Tus derechos</h2>
        <p>Puedes pedir ver tus datos, corregirlos, que se borren u oponerte a su uso (derechos ARCO), y retirar tu consentimiento.
          Escribe {contacto ? <>a <a className="font-bold underline" href={`mailto:${contacto}`}>{contacto}</a></> : "a la administración"} con tu nombre, tu casa y lo que pides.
          Te responderemos en los plazos que marca la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-[22px] font-bold">Cambios</h2>
        <p>Si cambia este aviso, lo publicaremos en la sección de Avisos de la app.</p>
      </section>
    </main>
  );
}
