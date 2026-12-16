"use server";
import { revalidatePath } from "next/cache";
import { exigirRol } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";
import { borrarCuenta, crearCuenta } from "@/lib/cuentas";

export type ResultadoAlta = { ok: boolean; mensaje: string } | null;

const TIPOS = ["titular", "familiar", "encargado", "inquilino"];
const ROLES = ["residente", "comite", "guardia", "admin"];

export async function darDeAlta(_: ResultadoAlta, f: FormData): Promise<ResultadoAlta> {
  const admin = await exigirRol("admin");
  const nombre = String(f.get("nombre") ?? "").trim();
  const email = String(f.get("email") ?? "").trim() || null;
  const telefono = String(f.get("telefono") ?? "").trim() || null;
  const rol = String(f.get("rol") ?? "residente");
  const unidad = String(f.get("unidad") ?? "");
  const tipo = String(f.get("tipo") ?? "titular");
  if (nombre.length < 3) return { ok: false, mensaje: "Escribe el nombre completo." };
  if (!ROLES.includes(rol)) return { ok: false, mensaje: "Rol inválido." };
  if (rol === "residente" && (!unidad || !TIPOS.includes(tipo)))
    return { ok: false, mensaje: "Elige la casa y el tipo de residente." };
  let id: string | null = null;
  try {
    id = await crearCuenta(email);
    const nuevo = id;
    await comoUsuario(admin.id, async (db) => {
      await db.query("insert into perfiles (id, nombre, telefono, rol) values ($1, $2, $3, $4)", [nuevo, nombre, telefono, rol]);
      if (rol === "residente") {
        await db.query("insert into membresias (unidad_id, perfil_id, tipo) values ($1, $2, $3)", [unidad, nuevo, tipo]);
      }
    });
    revalidatePath("/admin");
    return { ok: true, mensaje: `${nombre} quedó dado de alta. Ya puede entrar con su correo.` };
  } catch (e) {
    if (id) await borrarCuenta(id);
    const m = mensajeError(e);
    return { ok: false, mensaje: m.includes("un_titular_por_unidad") ? "Esa casa ya tiene titular." : m };
  }
}
