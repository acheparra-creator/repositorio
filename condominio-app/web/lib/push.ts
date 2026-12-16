import "server-only";
import * as webpush from "web-push";
import { pool } from "./db";

type Aviso = { titulo: string; cuerpo: string; url: string; tipo?: "alerta" | "aviso" };
type Suscripcion = { id: string; endpoint: string; p256dh: string; auth: string };

const configurado = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

// Sin garantía de entrega: el sistema operativo decide cuándo mostrarlo.
async function enviar(subs: Suscripcion[], aviso: Aviso) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:admin@example.com",
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  const payload = JSON.stringify(aviso);
  let enviados = 0, fallidos = 0;
  await Promise.all(subs.map(async (s) => {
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

// A todos los teléfonos suscritos, menos a quien lo provocó.
// Lectura del servidor (no del usuario): las suscripciones de otros no son visibles por RLS.
export async function avisarATodos(excepto: string, aviso: Aviso) {
  if (!configurado()) return { enviados: 0, fallidos: 0 };
  const { rows } = await pool.query<Suscripcion>(
    `select s.id, s.endpoint, s.p256dh, s.auth from suscripciones_push s
     join perfiles p on p.id = s.perfil_id where p.activo and s.perfil_id <> $1`,
    [excepto],
  );
  return enviar(rows, aviso);
}

// A ciertas personas (por id), menos a quien lo provocó.
export async function avisarA(ids: string[], excepto: string, aviso: Aviso) {
  if (!configurado() || ids.length === 0) return { enviados: 0, fallidos: 0 };
  const { rows } = await pool.query<Suscripcion>(
    `select s.id, s.endpoint, s.p256dh, s.auth from suscripciones_push s
     join perfiles p on p.id = s.perfil_id where p.activo and s.perfil_id = any($1::uuid[]) and s.perfil_id <> $2`,
    [ids, excepto],
  );
  return enviar(rows, aviso);
}

// A la administración y el comité.
export async function avisarAStaff(excepto: string, aviso: Aviso) {
  const { rows } = await pool.query<{ id: string }>("select id from perfiles where activo and rol in ('admin','comite')");
  return avisarA(rows.map((r) => r.id), excepto, aviso);
}
