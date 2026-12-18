import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, firmarSesion, leerSesion, opcionesCookie } from "@/lib/sesion";

// Renueva la sesión al usar la app, para que nadie tenga que pedir un código en plena emergencia.
// No da acceso: cada pantalla sigue revisando en la base que la persona esté activa (lib/auth.ts).
export async function proxy(req: NextRequest) {
  const res = NextResponse.next();
  if (req.method !== "GET") return res; // "Salir" es POST: nunca se renueva en la misma respuesta
  const s = await leerSesion(req.cookies.get(COOKIE)?.value);
  if (s?.porRenovar) res.cookies.set(COOKIE, await firmarSesion(s.id), opcionesCookie());
  return res;
}

export const config = { matcher: ["/((?!_next/|.*\\.(?:png|webp|wav|js|webmanifest)$).*)"] };
