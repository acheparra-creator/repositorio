import { idSesion } from "@/lib/auth";
import { alertasActivas } from "@/lib/alertas";

export const dynamic = "force-dynamic";

export async function GET() {
  const id = await idSesion();
  if (!id) return Response.json({ error: "No autorizado" }, { status: 401 });
  return Response.json(await alertasActivas(id), { headers: { "Cache-Control": "no-store" } });
}
