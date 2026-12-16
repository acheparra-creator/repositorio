import { idSesion } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";

export const dynamic = "force-dynamic";

// Foto del trabajador. RLS: solo la caseta, el staff y la propia casa la ven.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const uid = await idSesion();
  if (!uid) return new Response("No autorizado", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("No encontrado", { status: 404 });
  const r = await comoUsuario(uid, (db) => db.query("select foto, foto_tipo from pases where id = $1 and foto is not null", [id]));
  if (!r.rowCount) return new Response("No encontrado", { status: 404 });
  return new Response(r.rows[0].foto, {
    headers: { "Content-Type": r.rows[0].foto_tipo, "Cache-Control": "private, no-store" },
  });
}
