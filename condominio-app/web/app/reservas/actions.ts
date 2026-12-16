"use server";
import { revalidatePath } from "next/cache";
import { exigirRol, usuarioActual } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";

export type Resultado = { ok: boolean; mensaje: string } | null;
const esId = (s: string) => /^[0-9a-f-]{36}$/.test(s);
const esFecha = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const esHora = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

function listo(mensaje: string): Resultado {
  revalidatePath("/reservas", "layout");
  revalidatePath("/caseta");
  return { ok: true, mensaje };
}

export async function reservar(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await usuarioActual();
  const area = String(f.get("area") ?? "");
  const unidad = u.unidades.find((x) => x.id === String(f.get("unidad")));
  const dia = String(f.get("dia") ?? "");
  const desde = String(f.get("desde") ?? "");
  const hasta = String(f.get("hasta") ?? "");
  const nota = String(f.get("nota") ?? "").trim().slice(0, 200) || null;
  if (!unidad) return { ok: false, mensaje: "Elige tu casa." };
  if (!esId(area) || !esFecha(dia) || !esHora(desde) || !esHora(hasta)) return { ok: false, mensaje: "Elige el día y el horario." };
  if (hasta <= desde) return { ok: false, mensaje: "La hora de fin debe ser después de la de inicio." };
  try {
    const estado = await comoUsuario(u.id, async (db) => (await db.query<{ estado: string }>(
      `insert into reservas (area_id, unidad_id, reservada_por, inicio, fin, nota)
       values ($1, $2, auth.uid(), ($3::date + $4::time) at time zone 'America/Mexico_City',
               ($3::date + $5::time) at time zone 'America/Mexico_City', $6)
       returning estado`, [area, unidad.id, dia, desde, hasta, nota])).rows[0].estado);
    return listo(estado === "pendiente"
      ? "Reserva enviada. Queda apartada mientras la administración la aprueba."
      : "¡Reservado! La caseta ya lo ve en su lista del día.");
  } catch (e) {
    const m = mensajeError(e);
    return { ok: false, mensaje: m.charAt(0).toUpperCase() + m.slice(1) + (m.endsWith(".") ? "" : ".") };
  }
}

export async function cancelarReserva(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await usuarioActual();
  const id = String(f.get("reserva") ?? "");
  if (!esId(id)) return { ok: false, mensaje: "Reserva inválida." };
  const n = await comoUsuario(u.id, async (db) => (await db.query(
    "update reservas set estado = 'cancelada' where id = $1 and estado in ('pendiente','confirmada') and fin > now()", [id])).rowCount);
  return n ? listo("Reserva cancelada. El horario quedó libre.") : { ok: false, mensaje: "No se pudo cancelar." };
}

export async function revisarReserva(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await exigirRol("admin", "comite");
  const id = String(f.get("reserva") ?? "");
  const aprobar = f.get("decision") === "aprobar";
  const motivo = String(f.get("motivo") ?? "").trim();
  if (!esId(id)) return { ok: false, mensaje: "Reserva inválida." };
  if (!aprobar && motivo.length < 3) return { ok: false, mensaje: "Escribe el motivo para que el vecino lo sepa." };
  const n = await comoUsuario(u.id, async (db) => (await db.query(
    "update reservas set estado = $2, motivo_rechazo = $3 where id = $1 and estado = 'pendiente'",
    [id, aprobar ? "confirmada" : "rechazada", aprobar ? null : motivo])).rowCount);
  return n ? listo(aprobar ? "Reserva aprobada." : "Reserva rechazada.") : { ok: false, mensaje: "Ya estaba revisada." };
}

export async function guardarArea(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await exigirRol("admin");
  const id = String(f.get("id") ?? "");
  const nombre = String(f.get("nombre") ?? "").trim().slice(0, 60);
  const reglas = String(f.get("reglas") ?? "").trim().slice(0, 1000) || null;
  const abre = String(f.get("abre") ?? ""), cierra = String(f.get("cierra") ?? "");
  const maxHoras = Number(f.get("max_horas")), anticipacion = Number(f.get("anticipacion"));
  if (nombre.length < 2) return { ok: false, mensaje: "Escribe el nombre del área." };
  if (!esHora(abre) || !esHora(cierra) || cierra <= abre) return { ok: false, mensaje: "Revisa el horario: debe cerrar después de abrir." };
  if (!Number.isInteger(maxHoras) || maxHoras < 1 || maxHoras > 16) return { ok: false, mensaje: "Máximo de horas: de 1 a 16." };
  if (!Number.isInteger(anticipacion) || anticipacion < 1 || anticipacion > 365) return { ok: false, mensaje: "Anticipación: de 1 a 365 días." };
  const v = [nombre, reglas, abre, cierra, maxHoras, anticipacion,
    f.get("requiere_aprobacion") === "on", f.get("bloquear_morosos") === "on", f.get("activa") === "on"];
  try {
    await comoUsuario(u.id, (db) => esId(id)
      ? db.query(`update areas_comunes set nombre=$1, reglas=$2, hora_abre=$3, hora_cierra=$4, max_horas=$5,
                  anticipacion_dias=$6, requiere_aprobacion=$7, bloquear_morosos=$8, activa=$9 where id=$10`, [...v, id])
      : db.query(`insert into areas_comunes (nombre, reglas, hora_abre, hora_cierra, max_horas, anticipacion_dias,
                  requiere_aprobacion, bloquear_morosos, activa) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, v));
  } catch (e) {
    const m = mensajeError(e);
    return { ok: false, mensaje: m.includes("areas_comunes_nombre_key") ? "Ya existe un área con ese nombre." : m };
  }
  return listo(esId(id) ? "Área actualizada." : "Área creada.");
}
