"use client";
import { startTransition, useActionState, useRef, useState } from "react";
import { reducirImagen } from "@/lib/reducirImagen";
import { CATEGORIAS } from "@/lib/categorias";
import { registrarEgreso, type Resultado } from "../actions";

export function FormularioEgreso({ hoy }: { hoy: string }) {
  const [res, accion, enviando] = useActionState<Resultado, FormData>(registrarEgreso, null);
  const [factura, setFactura] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const f = e.target.files?.[0];
    if (!f) { setFactura(null); return; }
    const b = await reducirImagen(f).catch(() => null);
    if (!b) { setError("No pude leer ese archivo. Usa una foto o un PDF."); return; }
    if (b.size > 1024 * 1024) { setError("El archivo pesa más de 1 MB."); return; }
    setFactura(b);
  }
  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.delete("original");
    if (factura) fd.set("factura", factura, factura.type === "application/pdf" ? "factura.pdf" : "factura.jpg");
    startTransition(() => accion(fd));
  }
  const mensaje = error ? { ok: false, mensaje: error } : res;
  return (
    <form ref={form} onSubmit={enviar} className="card space-y-4" data-testid="egreso">
      <div>
        <label htmlFor="concepto" className="field-label">Concepto</label>
        <input id="concepto" name="concepto" required minLength={3} placeholder="Sueldo de vigilancia, diciembre" className="field-input" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="categoria" className="field-label">Categoría</label>
          <select id="categoria" name="categoria" className="field-input">{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        <div>
          <label htmlFor="proveedor" className="field-label">Proveedor (opcional)</label>
          <input id="proveedor" name="proveedor" className="field-input" />
        </div>
        <div>
          <label htmlFor="monto" className="field-label">Monto</label>
          <input id="monto" name="monto" required inputMode="decimal" className="field-input" />
        </div>
        <div>
          <label htmlFor="fecha" className="field-label">Fecha de pago</label>
          <input id="fecha" name="fecha" type="date" required max={hoy} defaultValue={hoy} className="field-input" />
        </div>
      </div>
      <div>
        <label htmlFor="original" className="field-label">Factura o recibo (foto o PDF, opcional)</label>
        <input id="original" name="original" type="file" accept="image/*,application/pdf" onChange={elegir} data-testid="factura-input" className="field-input py-3" />
      </div>
      {mensaje && (
        <p role={mensaje.ok ? "status" : "alert"} data-testid="resultado"
          className={`rounded-[12px] p-3 font-semibold ${mensaje.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
          {mensaje.ok ? "✓" : "✕"} {mensaje.mensaje}
        </p>
      )}
      <button disabled={enviando} className="btn btn-primary btn-lg w-full">{enviando ? "Guardando…" : "Registrar gasto"}</button>
    </form>
  );
}
