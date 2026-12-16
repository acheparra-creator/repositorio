import { idSesion } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { esMes, rangoMes } from "@/lib/dinero";
import { hoyLocal } from "@/lib/formato";

export const dynamic = "force-dynamic";

// Celda CSV: comillas y sin fórmulas (Excel ejecuta celdas que empiezan con = + - @).
function celda(v: unknown) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}
const monto = (c: string) => (Number(c) / 100).toFixed(2);

const CONSULTAS: Record<string, { encabezado: string[]; sql: string; fila: (r: Record<string, string>) => unknown[] }> = {
  ingresos: {
    encabezado: ["Fecha", "Casa", "Monto", "Método", "Referencia"],
    sql: `select p.pagado_el, u.numero, p.monto_centavos, p.metodo, p.referencia from pagos p join unidades u on u.id = p.unidad_id
          where p.estado = 'aprobado' and p.pagado_el between $1 and $2 order by p.pagado_el, u.numero::int`,
    fila: (r) => [r.pagado_el, r.numero, monto(r.monto_centavos), r.metodo, r.referencia],
  },
  egresos: {
    encabezado: ["Fecha", "Concepto", "Categoría", "Proveedor", "Monto"],
    sql: `select pagado_el, concepto, categoria, proveedor, monto_centavos from egresos
          where pagado_el between $1 and $2 order by pagado_el`,
    fila: (r) => [r.pagado_el, r.concepto, r.categoria, r.proveedor, monto(r.monto_centavos)],
  },
  morosidad: {
    encabezado: ["Casa", "Adeudo vencido", "Cargos vencidos", "Desde"],
    sql: `select numero, sum(pendiente_centavos)::bigint adeudo, count(*) cargos, min(vence_el) desde
          from cargos_estado where estado = 'vencido' and $1::date is not null and $2::date is not null
          group by numero order by numero::int`,
    fila: (r) => [r.numero, monto(r.adeudo), r.cargos, r.desde],
  },
};

export async function GET(req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  const uid = await idSesion();
  if (!uid) return new Response("No autorizado", { status: 401 });
  const { tipo } = await params;
  const c = CONSULTAS[tipo];
  if (!c) return new Response("No encontrado", { status: 404 });
  const q = new URL(req.url).searchParams.get("mes");
  const mes = esMes(q) ? q : hoyLocal().slice(0, 7);
  const { desde, hasta } = rangoMes(mes);
  const filas = await comoUsuario(uid, async (db) => {
    const rol = (await db.query<{ r: string | null }>("select mi_rol() r")).rows[0].r;
    if (rol !== "admin" && rol !== "comite") return null;
    return (await db.query(c.sql, [desde, hasta])).rows;
  });
  if (!filas) return new Response("Solo administración y comité", { status: 403 });
  const csv = "\uFEFF" + [c.encabezado, ...filas.map(c.fila)].map((f) => f.map(celda).join(",")).join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${tipo}-${mes}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
