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

export type ResultadoTrabajador =
  | { ok: true; id: string; nombre: string; casa: string; desde: string; hasta: string; qr: string; horario: string }
  | { ok: false; error: string }
  | null;

const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const MOTIVOS = ["limpieza", "jardinería", "obra", "mantenimiento", "cuidado de personas", "otro"];

function tipoImagen(b: Buffer): "image/jpeg" | "image/png" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

export async function crearPaseTrabajador(_: ResultadoTrabajador, f: FormData): Promise<ResultadoTrabajador> {
  const u = await usuarioActual();
  const unidad = String(f.get("unidad") ?? "");
  const nombre = String(f.get("nombre") ?? "").trim();
  const motivo = String(f.get("motivo") ?? "");
  const dias = f.getAll("dias").map(Number).filter((d) => d >= 1 && d <= 7);
  const desde = String(f.get("hora_inicio") ?? "");
  const hasta = String(f.get("hora_fin") ?? "");
  const vence = String(f.get("vence") ?? "");
  const foto = f.get("foto");
  if (nombre.length < 2) return { ok: false, error: "Escribe el nombre del trabajador." };
  if (!MOTIVOS.includes(motivo)) return { ok: false, error: "Elige a qué viene." };
  if (!dias.length) return { ok: false, error: "Elige al menos un día." };
  if (!HHMM.test(desde) || !HHMM.test(hasta) || hasta <= desde) return { ok: false, error: "Revisa el horario: la salida debe ser después de la entrada." };
  if (!FECHA.test(vence)) return { ok: false, error: "Elige hasta cuándo vale el pase." };
  if (!(foto instanceof File) || foto.size === 0) return { ok: false, error: "La foto es obligatoria: la caseta la ve al escanear." };
  if (foto.size > 200 * 1024) return { ok: false, error: "La foto es muy pesada. Intenta de nuevo." };
  const bytes = Buffer.from(await foto.arrayBuffer());
  const tipo = tipoImagen(bytes);
  if (!tipo) return { ok: false, error: "La foto debe ser JPG o PNG." };
  if (!u.unidades.some((x) => x.id === unidad)) return { ok: false, error: "Elige tu casa." };
  try {
    return await comoUsuario(u.id, async (db) => {
      const r = await db.query<{ token: string }>(
        `select crear_pase($1, 'recurrente', $2, $3, now(),
           ($4::date + time '23:59:59') at time zone 'America/Mexico_City',
           $5::int[], $6::time, $7::time, $8, null, $9) as token`,
        [unidad, nombre, motivo, vence, dias, desde, hasta, bytes, tipo],
      );
      const p = (await db.query(
        `select p.id, p.valido_desde, p.valido_hasta, un.numero from pases p join unidades un on un.id = p.unidad_id
         where p.creado_por = $1 order by p.created_at desc limit 1`, [u.id])).rows[0];
      revalidatePath("/pases");
      const ds = [...dias].sort().map((d) => DIAS[d - 1]).join(", ");
      return {
        ok: true, id: p.id, nombre, casa: p.numero, desde: fechaHora(p.valido_desde), hasta: fechaHora(p.valido_hasta),
        horario: `${ds}, de ${desde} a ${hasta}`, qr: await imagenQr(r.rows[0].token),
      };
    });
  } catch (e) {
    return { ok: false, error: mensajeError(e) };
  }
}
