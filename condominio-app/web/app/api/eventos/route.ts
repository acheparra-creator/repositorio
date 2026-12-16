import { idSesion } from "@/lib/auth";
import { escuchar, eventos } from "@/lib/eventos";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// En Vercel una conexión abierta todo el día mantiene la función viva y gasta la cuota gratis.
// Ahí se apaga (204 = el navegador deja de reconectar) y las pantallas consultan cada pocos
// segundos; la caseta revisa alertas cada 5 s y el aviso push llega aparte.
// EVENTOS_EN_VIVO=1 la vuelve a encender.
const enVivo = () => process.env.EVENTOS_EN_VIVO === "1" || (!process.env.VERCEL && process.env.EVENTOS_EN_VIVO !== "0");

// Server-Sent Events: avisa "alertas_panico" o "accesos" cuando algo cambia.
// No manda datos: la pantalla vuelve a consultar con sus permisos.
export async function GET(req: Request) {
  if (!(await idSesion())) return new Response("No autorizado", { status: 401 });
  if (!enVivo()) return new Response(null, { status: 204 });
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
