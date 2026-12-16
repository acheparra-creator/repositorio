"use server";
import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";
import { aCentavos } from "@/lib/dinero";
import { leerArchivo } from "@/lib/archivo";
import { hoyLocal } from "@/lib/formato";

export type ResultadoPago = { ok: boolean; mensaje: string } | null;

export async function avisarPago(_: ResultadoPago, f: FormData): Promise<ResultadoPago> {
  const u = await usuarioActual();
  const unidad = u.unidades.find((x) => x.id === String(f.get("unidad")));
  if (!unidad) return { ok: false, mensaje: "Elige tu casa." };
  const monto = aCentavos(String(f.get("monto") ?? ""));
  if (!monto) return { ok: false, mensaje: "Escribe el monto que pagaste, por ejemplo 1500 o 1,500.50." };
  const pagadoEl = String(f.get("fecha") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pagadoEl) || pagadoEl > hoyLocal()) return { ok: false, mensaje: "La fecha no puede ser futura." };
  const metodo = String(f.get("metodo") ?? "");
  if (!["transferencia", "deposito"].includes(metodo)) return { ok: false, mensaje: "Elige cómo pagaste." };
  const referencia = String(f.get("referencia") ?? "").trim().slice(0, 80) || null;
  const archivo = await leerArchivo(f.get("comprobante"));
  if (archivo === null) return { ok: false, mensaje: "Adjunta la foto o el PDF del comprobante." };
  if (typeof archivo === "string") return { ok: false, mensaje: archivo };
  try {
    await comoUsuario(u.id, (db) => db.query(
      `insert into pagos (unidad_id, monto_centavos, pagado_el, metodo, referencia, comprobante, comprobante_tipo, subido_por)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [unidad.id, monto, pagadoEl, metodo, referencia, archivo.datos, archivo.tipo, u.id]));
  } catch (e) {
    return { ok: false, mensaje: mensajeError(e) };
  }
  revalidatePath("/cuenta");
  return { ok: true, mensaje: "Listo. La administración revisará tu comprobante y verás el resultado en tu estado de cuenta." };
}
