"use server";
import { revalidatePath } from "next/cache";
import { exigirRol } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";
import { aCentavos, esMes } from "@/lib/dinero";
import { leerArchivo } from "@/lib/archivo";
import { hoyLocal } from "@/lib/formato";

export type Resultado = { ok: boolean; mensaje: string } | null;
const esFecha = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const esId = (s: string) => /^[0-9a-f-]{36}$/.test(s);

async function comoAdmin(fn: (id: string) => Promise<string>): Promise<Resultado> {
  const u = await exigirRol("admin");
  try {
    const mensaje = await fn(u.id);
    revalidatePath("/finanzas", "layout");
    revalidatePath("/cuenta");
    return { ok: true, mensaje };
  } catch (e) {
    return { ok: false, mensaje: mensajeError(e) };
  }
}

export async function revisarPago(_: Resultado, f: FormData): Promise<Resultado> {
  const id = String(f.get("pago") ?? "");
  const aprobar = f.get("decision") === "aprobar";
  const motivo = String(f.get("motivo") ?? "").trim();
  if (!esId(id)) return { ok: false, mensaje: "Pago inválido." };
  if (!aprobar && motivo.length < 3) return { ok: false, mensaje: "Escribe el motivo del rechazo para que el vecino sepa qué corregir." };
  return comoAdmin(async (uid) => {
    await comoUsuario(uid, (db) => db.query("select revisar_pago($1, $2, $3)", [id, aprobar, motivo || null]));
    return aprobar ? "Pago aprobado y aplicado a sus cargos." : "Pago rechazado.";
  });
}

export async function emitirCuotas(_: Resultado, f: FormData): Promise<Resultado> {
  const mes = String(f.get("mes") ?? "");
  if (!esMes(mes)) return { ok: false, mensaje: "Elige el mes." };
  return comoAdmin(async (uid) => {
    const r = await comoUsuario(uid, (db) => db.query<{ n: number }>("select emitir_cuotas($1) as n", [`${mes}-01`]));
    const n = r.rows[0].n;
    return n === 0 ? "Ese mes ya estaba emitido: no se duplicó nada." : `Se emitieron ${n} cuotas.`;
  });
}

export async function crearCargo(_: Resultado, f: FormData): Promise<Resultado> {
  const tipo = String(f.get("tipo") ?? "extraordinaria");
  const concepto = String(f.get("concepto") ?? "").trim();
  const monto = aCentavos(String(f.get("monto") ?? ""));
  const vence = String(f.get("vence") ?? "");
  const todas = f.get("todas") === "on";
  const casas = f.getAll("casas").map(String).filter(esId);
  if (!monto) return { ok: false, mensaje: "Escribe un monto válido." };
  if (!esFecha(vence)) return { ok: false, mensaje: "Elige la fecha de vencimiento." };
  if (!todas && casas.length === 0) return { ok: false, mensaje: "Elige las casas o marca «todas»." };
  return comoAdmin(async (uid) => {
    const r = await comoUsuario(uid, (db) => db.query<{ n: number }>(
      "select crear_cargo($1, $2, $3, $4, $5) as n", [todas ? null : casas, tipo, concepto, monto, vence]));
    return `Cargo creado para ${r.rows[0].n} casa${r.rows[0].n === 1 ? "" : "s"}.`;
  });
}

export async function cancelarCargo(_: Resultado, f: FormData): Promise<Resultado> {
  const id = String(f.get("cargo") ?? "");
  if (!esId(id)) return { ok: false, mensaje: "Cargo inválido." };
  return comoAdmin(async (uid) => {
    await comoUsuario(uid, (db) => db.query("select cancelar_cargo($1)", [id]));
    return "Cargo cancelado. Lo que tenía pagado se aplicó a otros cargos o quedó a favor.";
  });
}

export async function registrarPago(_: Resultado, f: FormData): Promise<Resultado> {
  const unidad = String(f.get("unidad") ?? "");
  const monto = aCentavos(String(f.get("monto") ?? ""));
  const fecha = String(f.get("fecha") ?? "");
  const metodo = String(f.get("metodo") ?? "efectivo");
  if (!esId(unidad)) return { ok: false, mensaje: "Elige la casa." };
  if (!monto) return { ok: false, mensaje: "Escribe un monto válido." };
  if (!esFecha(fecha) || fecha > hoyLocal()) return { ok: false, mensaje: "La fecha no puede ser futura." };
  if (!["efectivo", "transferencia", "deposito"].includes(metodo)) return { ok: false, mensaje: "Método inválido." };
  return comoAdmin(async (uid) => {
    await comoUsuario(uid, (db) => db.query("select registrar_pago($1, $2, $3, $4, $5)",
      [unidad, monto, fecha, metodo, String(f.get("referencia") ?? "").slice(0, 80)]));
    return "Pago registrado y aplicado.";
  });
}

export async function guardarAjustes(_: Resultado, f: FormData): Promise<Resultado> {
  const cuota = aCentavos(String(f.get("cuota") ?? ""));
  const dia = Number(f.get("dia"));
  const clabe = String(f.get("clabe") ?? "").replace(/\s/g, "");
  if (!cuota) return { ok: false, mensaje: "Escribe el monto de la cuota mensual." };
  if (!Number.isInteger(dia) || dia < 1 || dia > 28) return { ok: false, mensaje: "El día de vencimiento va del 1 al 28." };
  if (clabe && !/^\d{18}$/.test(clabe)) return { ok: false, mensaje: "La CLABE tiene 18 dígitos." };
  return comoAdmin(async (uid) => {
    await comoUsuario(uid, (db) => db.query(
      `update ajustes set cuota_centavos = $1, dia_vence = $2, banco = $3, clabe = $4, titular_cuenta = $5, updated_at = now() where id = 1`,
      [cuota, dia, String(f.get("banco") ?? "").trim() || null, clabe || null, String(f.get("titular") ?? "").trim() || null]));
    return "Ajustes guardados. La nueva cuota aplica a los meses que emitas desde ahora.";
  });
}

export async function registrarEgreso(_: Resultado, f: FormData): Promise<Resultado> {
  const concepto = String(f.get("concepto") ?? "").trim();
  const categoria = String(f.get("categoria") ?? "").trim();
  const monto = aCentavos(String(f.get("monto") ?? ""));
  const fecha = String(f.get("fecha") ?? "");
  if (concepto.length < 3) return { ok: false, mensaje: "Escribe el concepto." };
  if (!categoria) return { ok: false, mensaje: "Elige la categoría." };
  if (!monto) return { ok: false, mensaje: "Escribe un monto válido." };
  if (!esFecha(fecha) || fecha > hoyLocal()) return { ok: false, mensaje: "La fecha no puede ser futura." };
  const archivo = await leerArchivo(f.get("factura"));
  if (typeof archivo === "string") return { ok: false, mensaje: archivo };
  return comoAdmin(async (uid) => {
    await comoUsuario(uid, (db) => db.query(
      `insert into egresos (concepto, categoria, proveedor, monto_centavos, pagado_el, factura, factura_tipo, registrado_por)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [concepto, categoria, String(f.get("proveedor") ?? "").trim() || null, monto, fecha, archivo?.datos ?? null, archivo?.tipo ?? null, uid]));
    return "Gasto registrado. Ya lo ven todos los vecinos.";
  });
}
