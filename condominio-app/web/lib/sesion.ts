import { SignJWT, jwtVerify } from "jose";

// Cookie de sesión: la comparten lib/auth.ts (entrar y salir) y proxy.ts (renovar).
export const COOKIE = "sesion";
const DIAS = 90;               // sin usar la app
const RENOVAR_TRAS = 24 * 3600; // segundos: como mucho una renovación al día

function secreto() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET debe tener al menos 32 caracteres");
  return new TextEncoder().encode(s);
}

export const opcionesCookie = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: DIAS * 24 * 3600,
});

export const firmarSesion = (userId: string) =>
  new SignJWT({ sub: userId }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${DIAS}d`).sign(secreto());

export async function leerSesion(token: string | undefined): Promise<{ id: string; porRenovar: boolean } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secreto(), { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string") return null;
    return { id: payload.sub, porRenovar: Date.now() / 1000 - (payload.iat ?? 0) > RENOVAR_TRAS };
  } catch {
    return null;
  }
}
