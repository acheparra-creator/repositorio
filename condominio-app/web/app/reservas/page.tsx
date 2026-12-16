import Link from "next/link";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { hoyLocal } from "@/lib/formato";
import { diaLargo, libres, medias, sumarDias } from "@/lib/horario";
import { Encabezado } from "@/components/Encabezado";
import { FormAccion } from "@/components/FormAccion";
import { cancelarReserva, reservar, revisarReserva } from "./actions";

type Area = { id: string; nombre: string; reglas: string | null; abre: string; cierra: string; max_horas: number;
  anticipacion_dias: number; requiere_aprobacion: boolean; bloquear_morosos: boolean };
type Reserva = { id: string; area: string; dia: string; desde: string; hasta: string; estado: string; mia: boolean;
  numero: string; nota: string | null; motivo_rechazo: string | null };

const HORAS = `to_char(r.inicio at time zone 'America/Mexico_City', 'YYYY-MM-DD') dia,
  to_char(r.inicio at time zone 'America/Mexico_City', 'HH24:MI') desde,
  to_char(r.fin at time zone 'America/Mexico_City', 'HH24:MI') hasta`;

export default async function Reservas({ searchParams }: { searchParams: Promise<{ area?: string; dia?: string }> }) {
  const u = await usuarioActual();
  const staff = u.rol === "admin" || u.rol === "comite";
  const q = await searchParams;
  const hoy = hoyLocal();
  const dia = q.dia && /^\d{4}-\d{2}-\d{2}$/.test(q.dia) && q.dia >= hoy ? q.dia : hoy;
  const d = await comoUsuario(u.id, async (db) => {
    const areas = (await db.query<Area>(
      `select id, nombre, reglas, to_char(hora_abre,'HH24:MI') abre, to_char(hora_cierra,'HH24:MI') cierra, max_horas,
              anticipacion_dias, requiere_aprobacion, bloquear_morosos from areas_comunes where activa order by nombre`)).rows;
    const area = areas.find((a) => a.id === q.area) ?? areas[0];
    const sel = `select r.id, a.nombre area, ${HORAS}, r.estado, es_de_unidad(r.unidad_id) mia, u.numero, r.nota, r.motivo_rechazo
                 from reservas r join areas_comunes a on a.id = r.area_id join unidades u on u.id = r.unidad_id`;
    return {
      areas, area,
      delDia: area ? (await db.query<Reserva>(
        `${sel} where r.area_id = $1 and r.estado in ('pendiente','confirmada')
         and (r.inicio at time zone 'America/Mexico_City')::date = $2 order by r.inicio`, [area.id, dia])).rows : [],
      mias: (await db.query<Reserva>(
        `${sel} where es_de_unidad(r.unidad_id) and r.fin > now() - interval '1 day' and r.estado <> 'cancelada'
         order by r.inicio limit 20`)).rows,
      pendientes: staff ? (await db.query<Reserva>(`${sel} where r.estado = 'pendiente' and r.fin > now() order by r.inicio`)).rows : [],
      proximas: (await db.query<Reserva>(
        `${sel} where r.estado in ('pendiente','confirmada') and r.fin > now() and r.inicio < now() + interval '14 days'
         order by r.inicio limit 60`)).rows,
    };
  });
  const a = d.area;
  const huecos = a ? libres(a.abre, a.cierra, d.delDia) : [];
  const horas = a ? medias(a.abre, a.cierra) : [];
  // Otros vecinos ven "Ocupado"; la casa solo la ven la propia casa y el staff.
  const quien = (r: Reserva) => (r.mia ? "Tu reserva" : staff ? `Casa ${r.numero}` : "Ocupado") + (r.estado === "pendiente" ? " · por aprobar" : "");

  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[28px] font-bold">Reservas</h1>
          {u.rol === "admin" && <Link href="/reservas/areas" className="btn btn-secondary">Áreas</Link>}
        </div>

        {staff && d.pendientes.length > 0 && (
          <section className="space-y-3" data-testid="reservas-por-aprobar">
            <h2 className="text-[22px] font-bold">Por aprobar ({d.pendientes.length})</h2>
            {d.pendientes.map((r) => (
              <div key={r.id} className="card space-y-3">
                <p className="font-bold">{r.area} · Casa {r.numero}</p>
                <p className="text-text-muted">{diaLargo(r.dia)}, {r.desde} a {r.hasta}{r.nota ? ` · ${r.nota}` : ""}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormAccion accion={revisarReserva} boton="Aprobar" className="space-y-2">
                    <input type="hidden" name="reserva" value={r.id} /><input type="hidden" name="decision" value="aprobar" />
                  </FormAccion>
                  <FormAccion accion={revisarReserva} boton="Rechazar" variante="secondary" className="space-y-2">
                    <input type="hidden" name="reserva" value={r.id} /><input type="hidden" name="decision" value="rechazar" />
                    <label htmlFor={`m-${r.id}`} className="sr-only">Motivo</label>
                    <input id={`m-${r.id}`} name="motivo" placeholder="Motivo del rechazo" className="field-input" />
                  </FormAccion>
                </div>
              </div>
            ))}
          </section>
        )}

        {d.areas.length === 0 ? (
          <p className="card text-text-muted">La administración aún no ha dado de alta áreas comunes.</p>
        ) : a && (
          <>
            <nav className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" aria-label="Áreas">
              {d.areas.map((x) => (
                <Link key={x.id} href={`/reservas?area=${x.id}&dia=${dia}`} aria-current={x.id === a.id ? "page" : undefined}
                  className={`btn shrink-0 ${x.id === a.id ? "btn-primary" : "btn-secondary"}`}>{x.nombre}</Link>
              ))}
            </nav>
            <section className="card space-y-2">
              <p>Horario {a.abre} a {a.cierra} · máximo {a.max_horas} h · hasta {a.anticipacion_dias} días antes</p>
              {a.requiere_aprobacion && <p className="text-warning">La administración aprueba cada reserva.</p>}
              {a.bloquear_morosos && <p className="text-text-muted">Solo casas al corriente en sus pagos.</p>}
              {a.reglas && <p className="whitespace-pre-wrap text-text-muted">{a.reglas}</p>}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/reservas?area=${a.id}&dia=${sumarDias(dia, -1)}`} aria-disabled={dia <= hoy}
                  className={`btn btn-secondary ${dia <= hoy ? "pointer-events-none opacity-40" : ""}`}>‹</Link>
                <h2 className="text-center text-[20px] font-bold first-letter:uppercase" data-testid="dia">{diaLargo(dia)}</h2>
                <Link href={`/reservas?area=${a.id}&dia=${sumarDias(dia, 1)}`} className="btn btn-secondary" aria-label="Día siguiente">›</Link>
              </div>
              <ul className="card divide-y divide-border p-0" data-testid="agenda">
                {[...d.delDia.map((r) => ({ desde: r.desde, hasta: r.hasta, r })), ...huecos.map((h) => ({ ...h, r: null }))]
                  .sort((x, y) => x.desde.localeCompare(y.desde))
                  .map((s) => (
                    <li key={s.desde} className="flex items-center justify-between gap-3 px-5 py-3">
                      <span className="font-semibold">{s.desde} – {s.hasta}</span>
                      {s.r ? <span className={`badge ${s.r.mia ? "bg-accent-soft text-accent" : "bg-surface text-text-muted"}`}>{quien(s.r)}</span>
                        : <span className="badge bg-success-soft text-success">Libre</span>}
                    </li>
                  ))}
              </ul>
            </section>

            {u.unidades.length > 0 && huecos.length > 0 && (
              <FormAccion accion={reservar} boton={a.requiere_aprobacion ? "Pedir reserva" : "Reservar"} className="card space-y-4" testid="reservar">
                <h2 className="text-[22px] font-bold">Reservar {a.nombre}</h2>
                <input type="hidden" name="area" value={a.id} />
                <input type="hidden" name="dia" value={dia} />
                {u.unidades.length > 1 ? (
                  <div>
                    <label htmlFor="unidad" className="field-label">Casa</label>
                    <select id="unidad" name="unidad" className="field-input">
                      {u.unidades.map((x) => <option key={x.id} value={x.id}>Casa {x.numero}</option>)}
                    </select>
                  </div>
                ) : <input type="hidden" name="unidad" value={u.unidades[0].id} />}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="desde" className="field-label">De</label>
                    <select id="desde" name="desde" defaultValue={huecos[0].desde} className="field-input">
                      {horas.slice(0, -1).map((h) => <option key={h}>{h}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="hasta" className="field-label">A</label>
                    <select id="hasta" name="hasta" defaultValue={horas[Math.min(horas.indexOf(huecos[0].desde) + 4, horas.length - 1)]} className="field-input">
                      {horas.slice(1).map((h) => <option key={h}>{h}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="nota" className="field-label">Para qué (opcional, lo ve la caseta)</label>
                  <input id="nota" name="nota" maxLength={200} placeholder="Cumpleaños, unos 20 invitados" className="field-input" />
                </div>
              </FormAccion>
            )}
          </>
        )}

        {d.mias.length > 0 && (
          <section>
            <h2 className="mb-2 text-[22px] font-bold">Mis reservas</h2>
            <ul className="space-y-3" data-testid="mis-reservas">
              {d.mias.map((r) => (
                <li key={r.id} className="card space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold">{r.area}</p>
                      <p className="text-text-muted first-letter:uppercase">{diaLargo(r.dia)}, {r.desde} a {r.hasta}</p>
                    </div>
                    <span className={`badge ${r.estado === "confirmada" ? "bg-success-soft text-success" : r.estado === "pendiente" ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger"}`}>
                      {r.estado === "confirmada" ? "✓ Confirmada" : r.estado === "pendiente" ? "● Por aprobar" : "✕ Rechazada"}
                    </span>
                  </div>
                  {r.motivo_rechazo && <p className="rounded-[12px] bg-danger-soft p-3 text-danger">Motivo: {r.motivo_rechazo}</p>}
                  {r.estado !== "rechazada" && (
                    <FormAccion accion={cancelarReserva} boton="Cancelar reserva" variante="secondary" confirmar="¿Cancelar esta reserva?">
                      <input type="hidden" name="reserva" value={r.id} />
                    </FormAccion>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="mb-2 text-[22px] font-bold">Próximos 14 días</h2>
          {d.proximas.length === 0 ? <p className="card text-text-muted">Nada reservado.</p> : (
            <ul className="card divide-y divide-border p-0" data-testid="proximas">
              {d.proximas.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span><span className="font-semibold first-letter:uppercase">{diaLargo(r.dia)}</span>
                    <span className="block text-[15px] text-text-muted">{r.area} · {r.desde} a {r.hasta}</span></span>
                  <span className="text-right text-[15px] text-text-muted">{quien(r)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
