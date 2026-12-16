import { idSesion } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { responderArchivo } from "@/lib/archivo";

export const dynamic = "force-dynamic";

// Foto de un reporte. RLS: quien lo abrió, su casa y el staff.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const uid = await idSesion();
  if (!uid) return new Response("No autorizado", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("No encontrado", { status: 404 });
  const r = await comoUsuario(uid, (db) => db.query("select datos, tipo from ticket_fotos where id = $1", [id]));
  if (!r.rowCount) return new Response("No encontrado", { status: 404 });
  return responderArchivo(r.rows[0].datos, r.rows[0].tipo, "foto");
}
