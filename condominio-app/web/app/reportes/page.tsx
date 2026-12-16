import Link from "next/link";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { fechaHora } from "@/lib/formato";
import { ESTADOS_REPORTE, nombreCategoria, type EstadoReporte } from "@/lib/reportes";
import { Encabezado } from "@/components/Encabezado";

type Fila = { id: string; categoria: string; descripcion: string; estado: EstadoReporte; lugar: string | null;
  numero: string | null; updated_at: Date; mensajes: number; fotos: number };

export default async function Reportes({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const u = await usuarioActual();
  const staff = u.rol === "admin" || u.rol === "comite";
  const { estado: q } = await searchParams;
  // Staff: por defecto lo pendiente. Residentes: todo lo de su casa.
  const filtro = q === "todos" ? null : q && q in ESTADOS_REPORTE ? q : staff ? "pendientes" : null;
  const filas = await comoUsuario(u.id, async (db) => (await db.query<Fila>(
    `select t.id, t.categoria, t.descripcion, t.estado, t.lugar, un.numero, t.updated_at,
            (select count(*)::int from ticket_mensajes m where m.ticket_id = t.id) mensajes,
            (select count(*)::int from ticket_fotos f where f.ticket_id = t.id) fotos
     from tickets t left join unidades un on un.id = t.unidad_id
     where $1::text is null or ($1 = 'pendientes' and t.estado <> 'cerrado') or t.estado = $1
     order by (t.estado = 'cerrado'), t.updated_at desc limit 100`, [filtro])).rows);
  const pestanas = staff
    ? [["pendientes", "Pendientes"], ["abierto", "Abiertos"], ["en_proceso", "En proceso"], ["cerrado", "Cerrados"], ["todos", "Todos"]]
    : [];
  return (
    <>
      <Encabezado u={u} volver={u.rol === "guardia" ? "/caseta" : "/"} />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[28px] font-bold">Reportes</h1>
          <Link href="/reportes/nuevo" className="btn btn-primary">Reportar algo</Link>
        </div>
        {pestanas.length > 0 && (
          <nav className="flex flex-wrap gap-2" aria-label="Filtrar">
            {pestanas.map(([v, n]) => (
              <Link key={v} href={`/reportes?estado=${v}`} aria-current={(filtro ?? "todos") === v ? "page" : undefined}
                className={`btn px-4 ${(filtro ?? "todos") === v ? "btn-primary" : "btn-secondary"}`}>{n}</Link>
            ))}
          </nav>
        )}
        {filas.length === 0 ? <p className="card text-text-muted">{staff ? "No hay reportes aquí." : "No has hecho reportes."}</p> : (
          <ul className="space-y-3" data-testid="reportes">
            {filas.map((t) => (
              <li key={t.id}>
                <Link href={`/reportes/${t.id}`} className="card block">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[20px] font-bold">{nombreCategoria(t.categoria)} · {t.numero ? `Casa ${t.numero}` : t.lugar}</p>
                    <span className={`badge ${ESTADOS_REPORTE[t.estado].clase}`}>{ESTADOS_REPORTE[t.estado].nombre}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-text-muted">{t.descripcion}</p>
                  <p className="mt-1 text-[15px] text-text-muted">
                    {fechaHora(t.updated_at)}
                    {t.fotos > 0 && ` · ${t.fotos} foto${t.fotos > 1 ? "s" : ""}`}
                    {t.mensajes > 0 && ` · ${t.mensajes} mensaje${t.mensajes > 1 ? "s" : ""}`}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
