"use server";
import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";
import { CORREO_EXISTE, borrarCuenta, crearCuenta } from "@/lib/cuentas";
import { frase } from "@/lib/reportes";

export type Resultado = { ok: boolean; mensaje: string } | null;

const TIPOS = ["familiar", "encargado", "inquilino"];
const UUID = /^[0-9a-f-]{36}$/;

export async function altaFamiliar(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await usuarioActual();
  const unidad = String(f.get("unidad") ?? "");
  const nombre = String(f.get("nombre") ?? "").trim().slice(0, 120);
  const email = String(f.get("email") ?? "").trim() || null;
  const telefono = String(f.get("telefono") ?? "").trim().slice(0, 30) || null;
  const tipo = String(f.get("tipo") ?? "");
  // Revisión previa para no crear una cuenta que luego no se use; la base lo vuelve a revisar.
  if (!u.unidades.some((x) => x.id === unidad && x.tipo === "titular"))
    return { ok: false, mensaje: "Solo el titular de la casa da de alta a su familia." };
  if (nombre.length < 3) return { ok: false, mensaje: "Escribe el nombre completo." };
  if (!TIPOS.includes(tipo)) return { ok: false, mensaje: "Elige si es familiar, encargado o inquilino." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, mensaje: "Revisa el correo." };
  let id: string | null = null;
  try {
    id = await crearCuenta(email);
    const nuevo = id;
    await comoUsuario(u.id, (db) => db.query("select alta_familiar($1, $2, $3, $4, $5)", [unidad, nuevo, nombre, telefono, tipo]));
  } catch (e) {
    if (id) await borrarCuenta(id);
    const m = mensajeError(e);
    if (m === CORREO_EXISTE) return { ok: false, mensaje: "Ese correo ya tiene cuenta. Pide a la administración que lo agregue a tu casa." };
    return { ok: false, mensaje: frase(m) };
  }
  revalidatePath("/mi-casa");
  return { ok: true, mensaje: `${nombre} quedó dado de alta. Ya puede entrar con su correo.` };
}

export async function permisoPases(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await usuarioActual();
  const m = String(f.get("membresia") ?? "");
  const valor = f.get("valor") === "si";
  if (!UUID.test(m)) return { ok: false, mensaje: "Datos inválidos." };
  try {
    // RLS: solo el titular cambia a los demás de su casa (nunca al titular).
    const r = await comoUsuario(u.id, (db) => db.query(
      "update membresias set puede_generar_pases = $2 where id = $1 and activa and tipo <> 'titular'", [m, valor]));
    if (!r.rowCount) return { ok: false, mensaje: "Solo el titular puede cambiar esto." };
  } catch (e) {
    return { ok: false, mensaje: frase(mensajeError(e)) };
  }
  revalidatePath("/mi-casa");
  return { ok: true, mensaje: valor ? "Ya puede crear pases." : "Ya no puede crear pases." };
}

export async function bajaFamiliar(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await usuarioActual();
  const m = String(f.get("membresia") ?? "");
  if (!UUID.test(m)) return { ok: false, mensaje: "Datos inválidos." };
  try {
    await comoUsuario(u.id, (db) => db.query("select baja_familiar($1)", [m]));
  } catch (e) {
    return { ok: false, mensaje: frase(mensajeError(e)) };
  }
  revalidatePath("/mi-casa");
  return { ok: true, mensaje: "Quedó dado de baja." };
}
