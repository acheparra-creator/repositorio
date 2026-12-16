"use client";
import { startTransition, useActionState, useState } from "react";
import { importarPadron, type ResultadoPadron } from "./actions";

export function Importar() {
  const [res, accion, enviando] = useActionState<ResultadoPadron, FormData>(importarPadron, null);
  const [texto, setTexto] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ""; // permite volver a elegir el mismo archivo ya corregido
    if (!f) return;
    setNombre(f.name);
    const t = await f.text();
    setTexto(t);
    enviar(t, false);
  }
  function enviar(t: string, aplicar: boolean) {
    const fd = new FormData();
    fd.set("texto", t);
    fd.set("aplicar", aplicar ? "si" : "no");
    startTransition(() => accion(fd));
  }

  const listo = res?.ok && !res.aplicado && res.porCargar.length > 0;
  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <label htmlFor="archivo" className="field-label">Archivo CSV del padrón</label>
        <input id="archivo" type="file" accept=".csv,text/csv" onChange={elegir} data-testid="padron-input" className="field-input py-3" />
        {enviando && <p className="text-text-muted">Un momento… ({nombre})</p>}
      </div>
      {res && (
        <div className="card space-y-3" data-testid="padron-resultado">
          <p role={res.ok ? "status" : "alert"} className={`rounded-[12px] p-3 font-semibold ${res.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
            {res.ok ? "✓" : "✕"} {res.mensaje}
          </p>
          {res.errores.length > 0 && (
            <ul className="list-disc space-y-1 pl-6 text-danger" data-testid="padron-errores">{res.errores.map((e) => <li key={e}>{e}</li>)}</ul>
          )}
          {res.avisos.map((a) => <p key={a} className="rounded-[12px] bg-warning-soft p-3 text-warning">{a}</p>)}
          {res.porCargar.length > 0 && (
            <ul className="divide-y divide-border" data-testid="padron-lista">
              {res.porCargar.map((p) => (
                <li key={`${p.correo}-${p.nombre}`} className="flex justify-between gap-3 py-2">
                  <span>{p.nombre}<span className="block text-[15px] text-text-muted">{p.correo ?? "sin correo"}</span></span>
                  <span className="text-right text-[15px] text-text-muted">{p.casas || p.rol}</span>
                </li>
              ))}
            </ul>
          )}
          {listo && texto && (
            <button className="btn btn-primary btn-lg w-full" disabled={enviando}
              onClick={() => { if (window.confirm(`¿Dar de alta a ${res.porCargar.length} persona(s)?`)) enviar(texto, true); }}>
              Dar de alta a {res.porCargar.length} persona(s)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
