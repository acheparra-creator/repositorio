import { exigirRol } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { Encabezado } from "@/components/Encabezado";
import { FormAccion } from "@/components/FormAccion";
import { guardarArea } from "../actions";

type Area = { id: string; nombre: string; reglas: string | null; abre: string; cierra: string; max_horas: number;
  anticipacion_dias: number; requiere_aprobacion: boolean; bloquear_morosos: boolean; activa: boolean };

function Campos({ a }: { a?: Area }) {
  const k = a?.id ?? "nueva";
  return (
    <>
      {a && <input type="hidden" name="id" value={a.id} />}
      <div>
        <label htmlFor={`nombre-${k}`} className="field-label">Nombre</label>
        <input id={`nombre-${k}`} name="nombre" required defaultValue={a?.nombre} placeholder="Salón de usos múltiples" className="field-input" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`abre-${k}`} className="field-label">Abre</label>
          <input id={`abre-${k}`} name="abre" type="time" step={1800} required defaultValue={a?.abre ?? "10:00"} className="field-input" />
        </div>
        <div>
          <label htmlFor={`cierra-${k}`} className="field-label">Cierra</label>
          <input id={`cierra-${k}`} name="cierra" type="time" step={1800} required defaultValue={a?.cierra ?? "22:00"} className="field-input" />
        </div>
        <div>
          <label htmlFor={`max-${k}`} className="field-label">Máximo de horas</label>
          <input id={`max-${k}`} name="max_horas" type="number" min={1} max={16} required defaultValue={a?.max_horas ?? 5} className="field-input" />
        </div>
        <div>
          <label htmlFor={`ant-${k}`} className="field-label">Días de anticipación</label>
          <input id={`ant-${k}`} name="anticipacion" type="number" min={1} max={365} required defaultValue={a?.anticipacion_dias ?? 60} className="field-input" />
        </div>
      </div>
      <div>
        <label htmlFor={`reglas-${k}`} className="field-label">Reglas (las ven los vecinos)</label>
        <textarea id={`reglas-${k}`} name="reglas" rows={3} defaultValue={a?.reglas ?? ""} placeholder="Entregar limpio. Música hasta las 22:00." className="field-input min-h-24 py-3" />
      </div>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="requiere_aprobacion" defaultChecked={a?.requiere_aprobacion} className="size-6" /> La administración aprueba cada reserva</label>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="bloquear_morosos" defaultChecked={a?.bloquear_morosos} className="size-6" /> Solo casas al corriente en sus pagos</label>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="activa" defaultChecked={a?.activa ?? true} className="size-6" /> Disponible para reservar</label>
    </>
  );
}

export default async function Areas() {
  const u = await exigirRol("admin");
  const areas = await comoUsuario(u.id, async (db) => (await db.query<Area>(
    `select id, nombre, reglas, to_char(hora_abre,'HH24:MI') abre, to_char(hora_cierra,'HH24:MI') cierra, max_horas,
            anticipacion_dias, requiere_aprobacion, bloquear_morosos, activa from areas_comunes order by nombre`)).rows);
  return (
    <>
      <Encabezado u={u} volver="/reservas" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Áreas comunes</h1>
        {areas.map((a) => (
          <details key={a.id} className="card" data-testid={`area-${a.nombre}`}>
            <summary className="cursor-pointer text-[20px] font-bold">{a.nombre}{a.activa ? "" : " (no disponible)"}</summary>
            <FormAccion accion={guardarArea} boton="Guardar cambios" className="mt-4 space-y-4"><Campos a={a} /></FormAccion>
          </details>
        ))}
        <section className="card space-y-3">
          <h2 className="text-[22px] font-bold">Nueva área</h2>
          <FormAccion accion={guardarArea} boton="Crear área" testid="nueva-area"><Campos /></FormAccion>
        </section>
      </main>
    </>
  );
}
