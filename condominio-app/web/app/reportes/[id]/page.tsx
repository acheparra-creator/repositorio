import { notFound } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { fechaHora } from "@/lib/formato";
import { ESTADOS_REPORTE, nombreCategoria, type EstadoReporte } from "@/lib/reportes";
import { Encabezado } from "@/components/Encabezado";
import { FormAccion } from "@/components/FormAccion";
import { cambiarEstado, responder } from "../actions";

type Ticket = { categoria: string; descripcion: string; estado: EstadoReporte; lugar: string | null; numero: string | null;
  created_at: Date; autor: string | null; mio: boolean };
type Mensaje = { id: string; texto: string; created_at: Date; autor_rol: string | null; nombre: string | null; mio: boolean };

// Los residentes no ven perfiles del staff: su respuesta se firma con el rol.
function firma(m: Mensaje) {
  if (m.mio) return "Tú";
  if (m.autor_rol === "admin") return "Administración";
  if (m.autor_rol === "comite") return "Comité";
  if (m.autor_rol === "guardia") return "Caseta";
  return m.nombre ?? "Vecino";
}

export default async function Reporte({ params }: { params: Promise<{ id: string }> }) {
  const u = await usuarioActual();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = u.rol === "admin" || u.rol === "comite";
  const d = await comoUsuario(u.id, async (db) => {
    const t = (await db.query<Ticket>(
      `select t.categoria, t.descripcion, t.estado, t.lugar, un.numero, t.created_at, p.nombre autor, t.abierto_por = auth.uid() mio
       from tickets t left join unidades un on un.id = t.unidad_id left join perfiles p on p.id = t.abierto_por
       where t.id = $1`, [id])).rows[0];
    if (!t) return null;
    const fotos = (await db.query<{ id: string }>("select id from ticket_fotos where ticket_id = $1 order by created_at", [id])).rows;
    const mensajes = (await db.query<Mensaje>(
      `select m.id, m.texto, m.created_at, m.autor_rol, p.nombre, m.autor_id = auth.uid() mio
       from ticket_mensajes m left join perfiles p on p.id = m.autor_id
       where m.ticket_id = $1 order by m.created_at`, [id])).rows;
    return { t, fotos, mensajes };
  });
  if (!d) notFound();
  const { t } = d;
  const est = ESTADOS_REPORTE[t.estado];
  return (
    <>
      <Encabezado u={u} volver="/reportes" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <article className="card space-y-3">
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-[26px] font-bold">{nombreCategoria(t.categoria)}</h1>
            <span className={`badge ${est.clase}`} data-testid="estado">{est.nombre}</span>
          </div>
          <p className="text-text-muted">
            {t.numero ? `Casa ${t.numero}` : "Área común"}{t.lugar && ` · ${t.lugar}`} · {fechaHora(t.created_at)}
            {!t.mio && t.autor && ` · ${t.autor}`}
          </p>
          <p className="whitespace-pre-wrap text-[18px] leading-relaxed">{t.descripcion}</p>
          {d.fotos.length > 0 && (
            <ul className="grid grid-cols-3 gap-2" data-testid="fotos">
              {d.fotos.map((f, i) => (
                <li key={f.id}>
                  <a href={`/api/fotos-reporte/${f.id}`} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element -- archivo privado servido con la sesión */}
                    <img src={`/api/fotos-reporte/${f.id}`} alt={`Foto ${i + 1} del reporte`}
                      className="aspect-square w-full rounded-[12px] border border-border object-cover" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </article>

        {staff && (
          <section className="card space-y-3" data-testid="cambiar-estado">
            <h2 className="text-[20px] font-bold">Cambiar estado</h2>
            <div className="grid grid-cols-3 items-start gap-2">
              {(Object.keys(ESTADOS_REPORTE) as EstadoReporte[]).filter((e) => e !== t.estado).map((e) => (
                <FormAccion key={e} accion={cambiarEstado} boton={ESTADOS_REPORTE[e].nombre} variante="secondary" className="space-y-2">
                  <input type="hidden" name="ticket" value={id} />
                  <input type="hidden" name="estado" value={e} />
                </FormAccion>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-[22px] font-bold">Conversación</h2>
          {d.mensajes.length === 0 && <p className="text-text-muted">Aún no hay respuestas.</p>}
          <ul className="space-y-3" data-testid="mensajes">
            {d.mensajes.map((m) => (
              <li key={m.id} className={`card ${m.mio ? "ml-8 bg-accent-soft" : "mr-8"}`}>
                <p className="text-[15px] font-bold">{firma(m)} <span className="font-normal text-text-muted">· {fechaHora(m.created_at)}</span></p>
                <p className="mt-1 whitespace-pre-wrap">{m.texto}</p>
              </li>
            ))}
          </ul>
          {t.estado === "cerrado" ? (
            <p className="card text-text-muted">Reporte cerrado. Si el problema sigue, haz un reporte nuevo.</p>
          ) : (
            <FormAccion accion={responder} boton="Enviar mensaje" testid="responder" limpiar>
              <input type="hidden" name="ticket" value={id} />
              <label htmlFor="texto" className="field-label">Escribe un mensaje</label>
              <textarea id="texto" name="texto" required rows={3} maxLength={2000} className="field-input min-h-24 py-3" />
            </FormAccion>
          )}
        </section>
      </main>
    </>
  );
}
