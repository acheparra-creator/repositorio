"use server";
import { revalidatePath } from "next/cache";
import { exigirRol } from "@/lib/auth";
import { comoUsuario, mensajeError, pool } from "@/lib/db";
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

// Baja: la persona deja de poder entrar (la sesión se corta en su siguiente clic) y sale de sus casas.
// No se borra nada: la bitácora y los pagos la siguen nombrando.
export async function cambiarActivo(_: ResultadoAlta, f: FormData): Promise<ResultadoAlta> {
  const admin = await exigirRol("admin");
  const id = String(f.get("perfil") ?? "");
  const activar = f.get("activar") === "si";
  if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false, mensaje: "Datos inválidos." };
  if (id === admin.id) return { ok: false, mensaje: "No puedes darte de baja a ti mismo." };
  try {
    await comoUsuario(admin.id, async (db) => {
      await db.query("update perfiles set activo = $2 where id = $1", [id, activar]);
      if (activar) {
        await db.query("update membresias set activa = true where perfil_id = $1", [id]);
      } else {
        await db.query("update membresias set activa = false, puede_generar_pases = false where perfil_id = $1", [id]);
      }
    });
    // Las suscripciones de otros no se ven por RLS: las borra el servidor, ya confirmada la baja.
    if (!activar) await pool.query("delete from suscripciones_push where perfil_id = $1", [id]);
  } catch (e) {
    const m = mensajeError(e);
    return { ok: false, mensaje: m.includes("un_titular_por_unidad") ? "Su casa ya tiene otro titular: cámbialo primero." : m };
  }
  revalidatePath("/admin");
  return { ok: true, mensaje: activar ? "Reactivado." : "Dado de baja." };
}
