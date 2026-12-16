"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirRol, loginDeDesarrollo } from "@/lib/auth";
import { comoUsuario, mensajeError, pool } from "@/lib/db";
import { cabecerasSupabase } from "@/lib/entrada";

export type ResultadoAlta = { ok: boolean; mensaje: string } | null;

const TIPOS = ["titular", "familiar", "encargado", "inquilino"];
const ROLES = ["residente", "comite", "guardia", "admin"];

// Crea la cuenta en Supabase Auth (producción) o en el auth simulado (desarrollo).
// No manda correo: la persona entra después con el código que pide en /entrar.
async function crearCuenta(email: string | null): Promise<string> {
  const url = process.env.SUPABASE_URL;
  const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && llave) {
    if (!email) throw new Error("El correo es obligatorio: con él entra a la app.");
    const r = await fetch(`${url}/auth/v1/admin/users`, {
      method: "POST",
      headers: cabecerasSupabase(llave),
      body: JSON.stringify({ email: email.toLowerCase(), email_confirm: true }),
      cache: "no-store",
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 422 || j.error_code === "email_exists") throw new Error("Ese correo ya tiene cuenta.");
    if (!r.ok || typeof j.id !== "string") throw new Error(j.msg ?? j.message ?? "Supabase rechazó la cuenta");
    return j.id;
  }
  if (!loginDeDesarrollo()) throw new Error("Falta configurar Supabase para enviar invitaciones.");
  const id = randomUUID();
  await pool.query("insert into auth.users (id) values ($1)", [id]);
  return id;
}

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
  try {
    const id = await crearCuenta(email);
    await comoUsuario(admin.id, async (db) => {
      await db.query("insert into perfiles (id, nombre, telefono, rol) values ($1, $2, $3, $4)", [id, nombre, telefono, rol]);
      if (rol === "residente") {
        await db.query("insert into membresias (unidad_id, perfil_id, tipo) values ($1, $2, $3)", [unidad, id, tipo]);
      }
    });
    revalidatePath("/admin");
    return { ok: true, mensaje: `${nombre} quedó dado de alta. Ya puede entrar con su correo.` };
  } catch (e) {
    const m = mensajeError(e);
    return { ok: false, mensaje: m.includes("un_titular_por_unidad") ? "Esa casa ya tiene titular." : m };
  }
}
