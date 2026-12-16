import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { comoUsuario } from "./db";

const COOKIE = "sesion";
const DIAS = 30;

function secreto() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET debe tener al menos 32 caracteres");
  return new TextEncoder().encode(s);
}

export async function iniciarSesion(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DIAS}d`)
    .sign(secreto());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DIAS * 24 * 3600,
  });
}

export async function cerrarSesion() {
  (await cookies()).delete(COOKIE);
}

export async function idSesion(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secreto(), { algorithms: ["HS256"] });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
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
