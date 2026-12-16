"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirRol, loginDeDesarrollo } from "@/lib/auth";
import { comoUsuario, mensajeError, pool } from "@/lib/db";

export type ResultadoAlta = { ok: boolean; mensaje: string } | null;

const TIPOS = ["titular", "familiar", "encargado", "inquilino"];
const ROLES = ["residente", "comite", "guardia", "admin"];

// Crea la cuenta en Supabase Auth (producción) o en el auth simulado (desarrollo).
async function crearCuenta(email: string | null): Promise<string> {
  const url = process.env.SUPABASE_URL;
  const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && llave) {
    if (!email) throw new Error("En producción el correo es obligatorio para enviar la invitación.");
    const r = await fetch(`${url}/auth/v1/invite`, {
      method: "POST",
      headers: { apikey: llave, Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.msg ?? j.message ?? "Supabase rechazó la invitación");
    return j.id as string;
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
    return { ok: true, mensaje: `${nombre} quedó dado de alta.` };
  } catch (e) {
    const m = mensajeError(e);
    return { ok: false, mensaje: m.includes("un_titular_por_unidad") ? "Esa casa ya tiene titular." : m };
  }
}
