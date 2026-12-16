"use server";
import { after } from "next/server";
import { exigirRol, usuarioActual } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";
import { avisarATodos } from "@/lib/push";
import { TIPOS_ALERTA } from "@/lib/alertas";

type R = { ok: true; id?: string } | { ok: false; error: string };

export async function dispararAlerta(datos: { lat?: number | null; lng?: number | null }): Promise<R> {
  const u = await usuarioActual();
  const unidad = u.unidades[0]?.id ?? null;
  const lat = typeof datos.lat === "number" && Math.abs(datos.lat) <= 90 ? datos.lat : null;
  const lng = typeof datos.lng === "number" && Math.abs(datos.lng) <= 180 ? datos.lng : null;
  try {
    const id = await comoUsuario(u.id, async (db) => {
      const r = await db.query(
        `insert into alertas_panico (perfil_id, unidad_id, lat, lng) values (auth.uid(), $1, $2, $3)
         on conflict (perfil_id) where estado = 'activa' do nothing returning id`,
        [unidad, lat, lng],
      );
      if (r.rowCount) return r.rows[0].id as string;
      // Ya tenía una activa: se reutiliza (no se duplica la alarma).
      return (await db.query("select id from alertas_panico where perfil_id = auth.uid() and estado = 'activa'")).rows[0].id as string;
    });
    const casa = u.unidades.map((x) => x.numero).join(" y ");
    after(() => avisarATodos(u.id, {
      titulo: `ALERTA · Casa ${casa || "?"}`,
      cuerpo: "Un vecino pidió ayuda. La caseta ya fue avisada.",
      url: "/",
    }));
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: mensajeError(e) };
  }
}

export async function cambiarTipo(id: string, tipo: string): Promise<R> {
  const u = await usuarioActual();
  if (!(tipo in TIPOS_ALERTA)) return { ok: false, error: "Tipo inválido" };
  try {
    await comoUsuario(u.id, (db) => db.query("select tipo_alerta($1, $2)", [id, tipo]));
    return { ok: true };
  } catch (e) { return { ok: false, error: mensajeError(e) }; }
}

export async function marcarFalsa(id: string): Promise<R> {
  const u = await usuarioActual();
  try {
    await comoUsuario(u.id, (db) => db.query("select cerrar_alerta($1, 'falsa', 'marcada por quien la activó')", [id]));
    return { ok: true };
  } catch (e) { return { ok: false, error: mensajeError(e) }; }
}

export async function tomarAlerta(id: string): Promise<R> {
  const u = await exigirRol("guardia", "admin", "comite");
  try {
    await comoUsuario(u.id, (db) => db.query("select tomar_alerta($1)", [id]));
    return { ok: true };
  } catch (e) { return { ok: false, error: mensajeError(e) }; }
}

export async function cerrarAlerta(id: string, estado: "atendida" | "falsa", nota?: string): Promise<R> {
  const u = await exigirRol("guardia", "admin", "comite");
  if (estado !== "atendida" && estado !== "falsa") return { ok: false, error: "Estado inválido" };
  try {
    await comoUsuario(u.id, (db) => db.query("select cerrar_alerta($1, $2, $3)", [id, estado, nota ?? null]));
    return { ok: true };
  } catch (e) { return { ok: false, error: mensajeError(e) }; }
}

export async function guardarSuscripcion(s: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<R> {
  const u = await usuarioActual();
  if (!s?.endpoint?.startsWith("https://") || !s.keys?.p256dh || !s.keys?.auth) return { ok: false, error: "Suscripción inválida" };
  try {
    await comoUsuario(u.id, (db) => db.query(
      `insert into suscripciones_push (perfil_id, endpoint, p256dh, auth) values (auth.uid(), $1, $2, $3)
       on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth`,
      [s.endpoint, s.keys.p256dh, s.keys.auth],
    ));
    return { ok: true };
  } catch (e) { return { ok: false, error: mensajeError(e) }; }
}
