import { idSesion } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { responderArchivo } from "@/lib/archivo";

export const dynamic = "force-dynamic";

// Comprobante de pago. RLS: la propia casa y el staff.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const uid = await idSesion();
  if (!uid) return new Response("No autorizado", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("No encontrado", { status: 404 });
  const r = await comoUsuario(uid, (db) =>
    db.query("select comprobante, comprobante_tipo from pagos where id = $1 and comprobante is not null", [id]));
  if (!r.rowCount) return new Response("No encontrado", { status: 404 });
  return responderArchivo(r.rows[0].comprobante, r.rows[0].comprobante_tipo, "comprobante");
}
