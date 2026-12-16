import { idSesion } from "@/lib/auth";
import { escuchar, eventos } from "@/lib/eventos";

export const dynamic = "force-dynamic";

// Server-Sent Events: avisa "alertas_panico" o "accesos" cuando algo cambia.
// No manda datos: la pantalla vuelve a consultar con sus permisos.
export async function GET(req: Request) {
  if (!(await idSesion())) return new Response("No autorizado", { status: 401 });
  await escuchar();
  const enc = new TextEncoder();
  let limpiar = () => {};
  const stream = new ReadableStream({
    start(ctrl) {
      const enviar = (canal: string) => ctrl.enqueue(enc.encode(`event: ${canal}\ndata: 1\n\n`));
      const latido = setInterval(() => ctrl.enqueue(enc.encode(": latido\n\n")), 20000);
      eventos.on("cambio", enviar);
      ctrl.enqueue(enc.encode("retry: 3000\n\n"));
      limpiar = () => { clearInterval(latido); eventos.off("cambio", enviar); };
      req.signal.addEventListener("abort", () => { limpiar(); try { ctrl.close(); } catch {} });
    },
    cancel() { limpiar(); },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
