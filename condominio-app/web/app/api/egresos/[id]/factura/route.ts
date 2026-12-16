import { idSesion } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { responderArchivo } from "@/lib/archivo";

export const dynamic = "force-dynamic";

// Factura de un gasto. RLS: residentes, comité y administración (transparencia).
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const uid = await idSesion();
  if (!uid) return new Response("No autorizado", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("No encontrado", { status: 404 });
  const r = await comoUsuario(uid, (db) =>
    db.query("select factura, factura_tipo from egresos where id = $1 and factura is not null", [id]));
  if (!r.rowCount) return new Response("No encontrado", { status: 404 });
  return responderArchivo(r.rows[0].factura, r.rows[0].factura_tipo, "factura");
}
