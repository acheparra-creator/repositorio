import "server-only";
import { randomUUID } from "node:crypto";
import { loginDeDesarrollo } from "./auth";
import { pool } from "./db";
import { cabecerasSupabase } from "./entrada";

export const CORREO_EXISTE = "Ese correo ya tiene cuenta.";

// Crea la cuenta en Supabase Auth (producción) o en el auth simulado (desarrollo).
// No manda correo: la persona entra después con el código que pide en /entrar.
export async function crearCuenta(email: string | null): Promise<string> {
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
    if (r.status === 422 || j.error_code === "email_exists") throw new Error(CORREO_EXISTE);
    if (!r.ok || typeof j.id !== "string") throw new Error(j.msg ?? j.message ?? "Supabase rechazó la cuenta");
    return j.id;
  }
  if (!loginDeDesarrollo()) throw new Error("Falta configurar Supabase para crear cuentas.");
  const id = randomUUID();
  await pool.query("insert into auth.users (id) values ($1)", [id]);
  return id;
}

// Deshace una cuenta recién creada si el alta falló después. Sin perfil, nadie puede entrar con ella.
export async function borrarCuenta(id: string) {
  const url = process.env.SUPABASE_URL;
  const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    if (url && llave) {
      await fetch(`${url}/auth/v1/admin/users/${id}`, { method: "DELETE", headers: cabecerasSupabase(llave), cache: "no-store" });
    } else {
      await pool.query("delete from auth.users where id = $1", [id]);
    }
  } catch (e) {
    console.error("no pude borrar la cuenta huérfana", (e as Error).message);
  }
}
