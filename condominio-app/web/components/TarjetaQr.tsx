"use client";
import { useState } from "react";

type Props = { nombre: string; casa: string; desde: string; hasta: string; qr: string; horario?: string };

export function TarjetaQr({ nombre, casa, desde, hasta, qr, horario }: Props) {
  const [aviso, setAviso] = useState<string | null>(null);
  const texto = horario
    ? `Tu pase para entrar al condominio (casa ${casa}): ${horario}, hasta ${hasta}. Es personal: la caseta verá tu foto.`
    : `Pase para entrar al condominio (casa ${casa}). Muéstralo en caseta. Válido ${desde} a ${hasta}. Un solo uso.`;

  async function compartir() {
    try {
      const blob = await (await fetch(qr)).blob();
      const archivo = new File([blob], `pase-${nombre.replace(/\s+/g, "-")}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [archivo] })) {
        await navigator.share({ files: [archivo], text: texto });
        return;
      }
      setAviso("Tu navegador no puede compartir la imagen directo. Descárgala y envíala por WhatsApp.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setAviso("No se pudo compartir. Descarga la imagen.");
    }
  }

  return (
    <section className="card text-center" aria-live="polite">
      <p className="text-text-muted">{horario ? "Pase de trabajador" : "Pase de visita"} · Casa {casa}</p>
      <h2 className="text-[22px] font-bold">{nombre}</h2>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt={`Código QR del pase de ${nombre}, válido ${desde} a ${hasta}`}
        className="mx-auto my-3 w-full max-w-[280px] rounded-[12px] border border-border bg-white" data-testid="qr" />
      <p className="badge bg-accent-soft text-accent">● Vigente{horario ? "" : " · un solo uso"}</p>
      <p className="mt-2 text-text-muted">{horario ? <>{horario}<br />Hasta {hasta}</> : <>{desde} a {hasta}</>}</p>
      <div className="mt-4 space-y-2">
        <button type="button" onClick={compartir} className="btn btn-primary btn-lg w-full">Enviar por WhatsApp</button>
        <a href={qr} download={`pase-${nombre}.png`} className="btn btn-secondary w-full">Descargar imagen</a>
      </div>
      {aviso && <p className="mt-3 rounded-[12px] bg-warning-soft p-3 text-warning">{aviso}</p>}
      <p className="mt-3 text-[15px] text-text-muted">
        Por seguridad, este QR no se guarda. Si lo pierdes, genera uno nuevo desde Mis pases: el anterior dejará de servir.
      </p>
    </section>
  );
}
