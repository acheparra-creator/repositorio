import "server-only";
import * as webpush from "web-push";
import { pool } from "./db";

const configurado = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

// Envía un aviso a todos los teléfonos suscritos, menos a quien lo provocó.
// Sin garantía de entrega: el sistema operativo decide cuándo mostrarlo.
export async function avisarATodos(excepto: string, aviso: { titulo: string; cuerpo: string; url: string; tipo?: "alerta" | "aviso" }) {
  if (!configurado()) return { enviados: 0, fallidos: 0 };
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:admin@example.com",
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  // Lectura del servidor (no del usuario): las suscripciones de otros no son visibles por RLS.
  const { rows } = await pool.query(
    `select s.id, s.endpoint, s.p256dh, s.auth from suscripciones_push s
     join perfiles p on p.id = s.perfil_id where p.activo and s.perfil_id <> $1`,
    [excepto],
  );
  const payload = JSON.stringify(aviso);
  let enviados = 0, fallidos = 0;
  await Promise.all(rows.map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload,
        { TTL: 600, urgency: "high" },
      );
      enviados++;
    } catch (e) {
      fallidos++;
      const code = (e as { statusCode?: number }).statusCode;
      console.error("push fallido", code ?? (e as Error).message);
      if (code === 404 || code === 410) await pool.query("delete from suscripciones_push where id = $1", [s.id]);
    }
  }));
  return { enviados, fallidos };
}
