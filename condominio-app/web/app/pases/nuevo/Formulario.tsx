"use client";
import { startTransition, useActionState } from "react";
import { crearPase, type ResultadoPase } from "../actions";
import { TarjetaQr } from "@/components/TarjetaQr";

type Props = { unidades: { id: string; numero: string }[]; hoy: string };

export function Formulario({ unidades, hoy }: Props) {
  const [res, accion, enviando] = useActionState<ResultadoPase, FormData>(crearPase, null);
  if (res?.ok) return <TarjetaQr {...res} />;
  return (
    <form className="card space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      startTransition(() => accion(fd));
    }}>
      {unidades.length > 1 ? (
        <div>
          <label htmlFor="unidad" className="field-label">¿A qué casa viene?</label>
          <select id="unidad" name="unidad" className="field-input">
            {unidades.map((x) => <option key={x.id} value={x.id}>Casa {x.numero}</option>)}
          </select>
        </div>
      ) : (
        <input type="hidden" name="unidad" value={unidades[0].id} />
      )}
      <div>
        <label htmlFor="nombre" className="field-label">Nombre de la visita</label>
        <input id="nombre" name="nombre" required minLength={2} autoComplete="off" className="field-input" />
      </div>
      <div>
        <label htmlFor="fecha" className="field-label">Día</label>
        <input id="fecha" name="fecha" type="date" required defaultValue={hoy} min={hoy} className="field-input" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="desde" className="field-label">Llega desde</label>
          <input id="desde" name="desde" type="time" required defaultValue="09:00" className="field-input" />
        </div>
        <div>
          <label htmlFor="hasta" className="field-label">Hasta</label>
          <input id="hasta" name="hasta" type="time" required defaultValue="21:00" className="field-input" />
        </div>
      </div>
      {res && !res.ok && (
        <p role="alert" data-testid="error" className="rounded-[12px] bg-danger-soft p-3 font-semibold text-danger">✕ {res.error}</p>
      )}
      <button disabled={enviando} className="btn btn-primary btn-lg w-full">
        {enviando ? "Creando…" : "Crear pase"}
      </button>
    </form>
  );
}
