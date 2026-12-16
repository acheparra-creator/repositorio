"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { darDeAlta, type ResultadoAlta } from "./actions";

export function FormularioAlta({ unidades }: { unidades: { id: string; numero: string }[] }) {
  const [res, accion, enviando] = useActionState<ResultadoAlta, FormData>(darDeAlta, null);
  const form = useRef<HTMLFormElement>(null);
  // Se vacía solo cuando el alta salió bien; con error se conserva lo escrito.
  useEffect(() => { if (res?.ok) form.current?.reset(); }, [res]);
  return (
    <form ref={form} className="card space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      startTransition(() => accion(fd));
    }}>
      <div>
        <label htmlFor="nombre" className="field-label">Nombre completo</label>
        <input id="nombre" name="nombre" required className="field-input" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="email" className="field-label">Correo</label>
          <input id="email" name="email" type="email" className="field-input" />
        </div>
        <div>
          <label htmlFor="telefono" className="field-label">Celular</label>
          <input id="telefono" name="telefono" type="tel" inputMode="tel" className="field-input" />
        </div>
      </div>
      <div>
        <label htmlFor="rol" className="field-label">Rol</label>
        <select id="rol" name="rol" className="field-input" defaultValue="residente">
          <option value="residente">Residente</option>
          <option value="comite">Comité</option>
          <option value="guardia">Guardia (caseta)</option>
          <option value="admin">Administración</option>
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="unidad" className="field-label">Casa</label>
          <select id="unidad" name="unidad" className="field-input">
            {unidades.map((x) => <option key={x.id} value={x.id}>Casa {x.numero}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="tipo" className="field-label">Tipo</label>
          <select id="tipo" name="tipo" className="field-input">
            <option value="titular">Titular (paga y vota)</option>
            <option value="familiar">Familiar</option>
            <option value="encargado">Encargado</option>
            <option value="inquilino">Inquilino</option>
          </select>
        </div>
      </div>
      <p className="text-[15px] text-text-muted">Casa y tipo solo aplican a residentes.</p>
      {res && (
        <p role={res.ok ? "status" : "alert"} data-testid="resultado-alta"
          className={`rounded-[12px] p-3 font-semibold ${res.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
          {res.ok ? "✓" : "✕"} {res.mensaje}
        </p>
      )}
      <button disabled={enviando} className="btn btn-primary btn-lg w-full">{enviando ? "Guardando…" : "Dar de alta"}</button>
    </form>
  );
}
