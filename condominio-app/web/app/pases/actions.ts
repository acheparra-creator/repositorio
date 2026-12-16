"use server";
import QRCode from "qrcode";
import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";
import { fechaHora } from "@/lib/formato";

export type ResultadoPase =
  | { ok: true; id: string; nombre: string; casa: string; desde: string; hasta: string; qr: string }
  | { ok: false; error: string }
  | null;

// El QR solo lleva el token al azar. El token nunca se guarda ni viaja en una URL.
async function imagenQr(token: string) {
  return QRCode.toDataURL(token, { errorCorrectionLevel: "M", margin: 4, width: 560 });
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export async function crearPase(_: ResultadoPase, f: FormData): Promise<ResultadoPase> {
  const u = await usuarioActual();
  const unidad = String(f.get("unidad") ?? "");
  const nombre = String(f.get("nombre") ?? "").trim();
  const fecha = String(f.get("fecha") ?? "");
  const desde = String(f.get("desde") ?? "");
  const hasta = String(f.get("hasta") ?? "");
  if (nombre.length < 2) return { ok: false, error: "Escribe el nombre de la visita." };
  if (!FECHA.test(fecha) || !HHMM.test(desde) || !HHMM.test(hasta))
    return { ok: false, error: "Revisa la fecha y las horas." };
  if (hasta <= desde) return { ok: false, error: "La hora de salida debe ser después de la de llegada." };
  if (!u.unidades.some((x) => x.id === unidad)) return { ok: false, error: "Elige tu casa." };
  try {
    return await comoUsuario(u.id, async (db) => {
      // Las horas se interpretan en la hora local del condominio, dentro de la base.
      const r = await db.query<{ token: string }>(
        `select crear_pase($1, 'unico', $2, 'visita',
           ($3::date + $4::time) at time zone 'America/Mexico_City',
           ($3::date + $5::time) at time zone 'America/Mexico_City') as token`,
        [unidad, nombre, fecha, desde, hasta],
      );
      const p = await db.query(
        `select p.id, p.valido_desde, p.valido_hasta, un.numero from pases p
         join unidades un on un.id = p.unidad_id
         where p.creado_por = $1 order by p.created_at desc limit 1`,
        [u.id],
      );
      const row = p.rows[0];
      revalidatePath("/pases");
      return {
        ok: true, id: row.id, nombre, casa: row.numero,
        desde: fechaHora(row.valido_desde), hasta: fechaHora(row.valido_hasta),
        qr: await imagenQr(r.rows[0].token),
      };
    });
  } catch (e) {
    return { ok: false, error: mensajeError(e) };
  }
}

export async function nuevoQr(_: ResultadoPase, f: FormData): Promise<ResultadoPase> {
  const u = await usuarioActual();
  const id = String(f.get("id") ?? "");
  try {
    return await comoUsuario(u.id, async (db) => {
      const r = await db.query<{ token: string }>("select rotar_token_pase($1) as token", [id]);
      const p = await db.query(
        `select p.nombre_visitante, p.valido_desde, p.valido_hasta, un.numero from pases p
         join unidades un on un.id = p.unidad_id where p.id = $1`, [id]);
      const row = p.rows[0];
      return {
        ok: true, id, nombre: row.nombre_visitante, casa: row.numero,
        desde: fechaHora(row.valido_desde), hasta: fechaHora(row.valido_hasta),
        qr: await imagenQr(r.rows[0].token),
      };
    });
  } catch (e) {
    return { ok: false, error: mensajeError(e) };
  }
}

export async function revocarPase(f: FormData) {
  const u = await usuarioActual();
  const id = String(f.get("id") ?? "");
  await comoUsuario(u.id, (db) =>
    db.query("update pases set revocado_el = now() where id = $1 and revocado_el is null", [id]),
  );
  revalidatePath("/pases");
}
