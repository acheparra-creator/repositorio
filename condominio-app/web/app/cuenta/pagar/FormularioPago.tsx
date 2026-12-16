"use client";
import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { reducirImagen } from "@/lib/reducirImagen";
import { avisarPago, type ResultadoPago } from "../actions";

type Props = { unidades: { id: string; numero: string }[]; elegida: string; hoy: string };

export function FormularioPago({ unidades, elegida, hoy }: Props) {
  const [res, accion, enviando] = useActionState<ResultadoPago, FormData>(avisarPago, null);
  const [archivo, setArchivo] = useState<{ blob: Blob; nombre: string; vista: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (res?.ok) {
    return (
      <div className="card space-y-4">
        <p role="status" data-testid="resultado-pago" className="rounded-[12px] bg-success-soft p-3 font-semibold text-success">✓ {res.mensaje}</p>
        <Link href="/cuenta" className="btn btn-primary btn-lg w-full">Ver mi estado de cuenta</Link>
      </div>
    );
  }

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const blob = await reducirImagen(f);
      if (blob.size > 1024 * 1024) { setError("El archivo pesa más de 1 MB. Toma una captura de pantalla del comprobante."); return; }
      setArchivo({ blob, nombre: f.name, vista: blob.type.startsWith("image/") ? URL.createObjectURL(blob) : null });
    } catch {
      setError("No pude leer ese archivo. Usa una foto o un PDF.");
    }
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!archivo) { setError("Adjunta la foto o el PDF del comprobante."); return; }
    const fd = new FormData(e.currentTarget);
    fd.delete("original");
    fd.set("comprobante", archivo.blob, archivo.blob.type === "application/pdf" ? "comprobante.pdf" : "comprobante.jpg");
    startTransition(() => accion(fd));
  }

  const mensaje = error ?? (res && !res.ok ? res.mensaje : null);
  return (
    <form onSubmit={enviar} className="card space-y-4">
      {unidades.length > 1 && (
        <div>
          <label htmlFor="unidad" className="field-label">Casa</label>
          <select id="unidad" name="unidad" defaultValue={elegida} className="field-input">
            {unidades.map((u) => <option key={u.id} value={u.id}>Casa {u.numero}</option>)}
          </select>
        </div>
      )}
      {unidades.length === 1 && <input type="hidden" name="unidad" value={elegida} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="monto" className="field-label">Monto pagado</label>
          <input id="monto" name="monto" required inputMode="decimal" placeholder="1500.00" className="field-input" />
        </div>
        <div>
          <label htmlFor="fecha" className="field-label">Fecha del pago</label>
          <input id="fecha" name="fecha" type="date" required max={hoy} defaultValue={hoy} className="field-input" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="metodo" className="field-label">¿Cómo pagaste?</label>
          <select id="metodo" name="metodo" className="field-input" defaultValue="transferencia">
            <option value="transferencia">Transferencia</option>
            <option value="deposito">Depósito en banco</option>
          </select>
        </div>
        <div>
          <label htmlFor="referencia" className="field-label">Folio o clave de rastreo (opcional)</label>
          <input id="referencia" name="referencia" maxLength={80} className="field-input" />
        </div>
      </div>
      <div>
        <label htmlFor="original" className="field-label">Comprobante (foto, captura o PDF)</label>
        <input id="original" name="original" type="file" accept="image/*,application/pdf" onChange={elegir}
          data-testid="comprobante-input" className="field-input py-3" />
        {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) */}
        {archivo?.vista && <img src={archivo.vista} alt="Vista del comprobante" className="mt-3 max-h-64 rounded-[12px] border border-border" />}
        {archivo && !archivo.vista && <p className="mt-2 text-text-muted">PDF listo: {archivo.nombre}</p>}
      </div>
      {mensaje && <p role="alert" data-testid="error" className="rounded-[12px] bg-danger-soft p-3 font-semibold text-danger">✕ {mensaje}</p>}
      <button disabled={enviando} className="btn btn-primary btn-lg w-full">{enviando ? "Enviando…" : "Enviar comprobante"}</button>
    </form>
  );
}
