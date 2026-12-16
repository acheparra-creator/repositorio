"use client";
import { useActionState, useEffect, useRef } from "react";
import { registrarManual, type ResultadoManual } from "./actions";

export function EntradaManual({ unidades }: { unidades: { id: string; numero: string }[] }) {
  const [res, accion, enviando] = useActionState<ResultadoManual, FormData>(registrarManual, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (res?.ok) form.current?.reset(); }, [res]);
  return (
    <details className="rounded-[20px] bg-caseta-surface p-4">
      <summary className="cursor-pointer text-[20px] font-bold">Registrar entrada sin QR</summary>
      <form ref={form} action={accion} className="mt-4 space-y-3">
        <div>
          <label htmlFor="m-nombre" className="mb-1 block font-semibold">Nombre o empresa</label>
          <input id="m-nombre" name="nombre" required minLength={2} placeholder="Ej. Gas, paquetería, policía"
            className="h-[52px] w-full rounded-[12px] border-[1.5px] border-caseta-text-muted bg-caseta-bg px-3 text-caseta-text" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="m-casa" className="mb-1 block font-semibold">Casa</label>
            <select id="m-casa" name="unidad" className="h-[52px] w-full rounded-[12px] border-[1.5px] border-caseta-text-muted bg-caseta-bg px-3 text-caseta-text">
              <option value="">Ninguna / áreas comunes</option>
              {unidades.map((u) => <option key={u.id} value={u.id}>Casa {u.numero}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="m-placa" className="mb-1 block font-semibold">Placa</label>
            <input id="m-placa" name="placa" autoCapitalize="characters"
              className="h-[52px] w-full rounded-[12px] border-[1.5px] border-caseta-text-muted bg-caseta-bg px-3 text-caseta-text" />
          </div>
        </div>
        {res && <p role="status" data-testid="manual-resultado" className={res.ok ? "font-bold text-success-soft" : "font-bold text-danger-soft"}>{res.ok ? "✓" : "✕"} {res.mensaje}</p>}
        <button disabled={enviando} className="btn btn-lg w-full bg-caseta-ok text-white">{enviando ? "Guardando…" : "Registrar entrada"}</button>
      </form>
    </details>
  );
}
