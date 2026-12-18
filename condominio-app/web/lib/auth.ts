import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { comoUsuario } from "./db";
import { COOKIE, firmarSesion, leerSesion, opcionesCookie } from "./sesion";

export async function iniciarSesion(userId: string) {
  (await cookies()).set(COOKIE, await firmarSesion(userId), opcionesCookie());
}

export async function cerrarSesion() {
  (await cookies()).delete(COOKIE);
}

export async function idSesion(): Promise<string | null> {
  return (await leerSesion((await cookies()).get(COOKIE)?.value))?.id ?? null;
}

export type Rol = "admin" | "comite" | "guardia" | "residente";
export type Usuario = {
  id: string;
  nombre: string;
  rol: Rol;
  unidades: { id: string; numero: string; tipo: string }[];
};

// Carga al usuario de la sesión. Si no hay sesión o está inactivo, a /entrar.
export async function usuarioActual(): Promise<Usuario> {
  const id = await idSesion();
  if (!id) redirect("/entrar");
  const u = await comoUsuario(id, async (db) => {
    const p = await db.query("select id, nombre, rol from perfiles where id = $1 and activo", [id]);
    if (!p.rowCount) return null;
    const un = await db.query(
      `select u.id, u.numero, m.tipo from membresias m join unidades u on u.id = m.unidad_id
       where m.perfil_id = $1 and m.activa order by u.numero::int`,
      [id],
    );
    return { ...p.rows[0], unidades: un.rows } as Usuario;
  });
  if (!u) redirect("/entrar");
  return u;
}

export async function exigirRol(...roles: Rol[]): Promise<Usuario> {
  const u = await usuarioActual();
  if (!roles.includes(u.rol)) redirect("/");
  return u;
}

// La entrada de prueba deja entrar como cualquiera: solo en la máquina local.
// Aunque alguien ponga DEV_LOGIN=1 por error, no funciona en Vercel ni con Supabase configurado.
export const loginDeDesarrollo = () =>
  process.env.DEV_LOGIN === "1" && !process.env.VERCEL && !process.env.SUPABASE_URL;
