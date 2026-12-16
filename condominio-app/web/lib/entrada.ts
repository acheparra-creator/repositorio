import "server-only";
import { createHash } from "node:crypto";
import { pool } from "./db";

// Entrada con código de 6 dígitos que Supabase Auth manda por correo.
// Se usa código y no enlace porque en iPhone el enlace abre Safari, no la app
// instalada en la pantalla de inicio, y la sesión quedaría en el lugar equivocado.

const MAX_ENVIOS = 3;   // correos por persona cada 15 min
const MAX_CODIGOS = 5;  // códigos equivocados por persona cada 15 min

export const entradaPorCorreo = () =>
  Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);

export function normalizarCorreo(email: string) {
  return email.trim().toLowerCase();
}

const huella = (email: string) => createHash("sha256").update(email).digest("hex");

async function intentosRecientes(email: string, tipo: "envio" | "codigo") {
  const r = await pool.query<{ n: number }>(
    `select count(*)::int as n from intentos_entrada
     where email_hash = $1 and tipo = $2 and not ok and creado_el > now() - interval '15 minutes'`,
    [huella(email), tipo],
  );
  return r.rows[0].n;
}

async function anotar(email: string, tipo: "envio" | "codigo", ok: boolean) {
  await pool.query("insert into intentos_entrada (email_hash, tipo, ok) values ($1, $2, $3)", [huella(email), tipo, ok]);
  // limpieza: no guardar más de un día
  await pool.query("delete from intentos_entrada where creado_el < now() - interval '1 day'");
}

// Llaves nuevas (sb_publishable_/sb_secret_) van solo en `apikey`; las antiguas (JWT
// que empiezan con eyJ) también en Authorization.
export function cabecerasSupabase(llave: string): Record<string, string> {
  const h: Record<string, string> = { apikey: llave, "Content-Type": "application/json" };
  if (llave.startsWith("eyJ")) h.Authorization = `Bearer ${llave}`;
  return h;
}

async function gotrue(ruta: string, cuerpo: unknown) {
  const llave = process.env.SUPABASE_ANON_KEY!;
  const r = await fetch(`${process.env.SUPABASE_URL}/auth/v1/${ruta}`, {
    method: "POST",
    headers: cabecerasSupabase(llave),
    body: JSON.stringify(cuerpo),
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}

export type Paso = { ok: boolean; mensaje: string };

// Pide a Supabase que mande el código. Solo a cuentas que la administración dio de alta
// (create_user: false). Por privacidad la respuesta es la misma exista o no la cuenta.
export async function enviarCodigo(emailCrudo: string): Promise<Paso> {
  const email = normalizarCorreo(emailCrudo);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, mensaje: "Escribe un correo válido." };
  if ((await intentosRecientes(email, "envio")) >= MAX_ENVIOS)
    return { ok: false, mensaje: "Ya pediste varios códigos. Espera 15 minutos." };
  const r = await gotrue("otp", { email, create_user: false });
  // Se anota como no-ok para que cuente contra el límite de envíos.
  await anotar(email, "envio", false);
  if (r.status === 429) return { ok: false, mensaje: "Demasiados correos en este momento. Intenta en unos minutos." };
  if (!r.ok && r.status >= 500) {
    console.error("[entrada] Supabase otp", r.status, r.j);
    return { ok: false, mensaje: "No se pudo enviar el correo. Intenta más tarde." };
  }
  return { ok: true, mensaje: "Si tu correo está registrado, te llegó un código de 6 dígitos." };
}

// Comprueba el código con Supabase y devuelve el id de la cuenta, o un mensaje.
export async function verificarCodigo(emailCrudo: string, codigoCrudo: string): Promise<{ id: string } | Paso> {
  const email = normalizarCorreo(emailCrudo);
  const codigo = codigoCrudo.replace(/\D/g, "");
  if (codigo.length !== 6) return { ok: false, mensaje: "El código tiene 6 dígitos." };
  if ((await intentosRecientes(email, "codigo")) >= MAX_CODIGOS)
    return { ok: false, mensaje: "Demasiados intentos. Espera 15 minutos y pide un código nuevo." };
  const r = await gotrue("verify", { type: "email", email, token: codigo });
  const id = r.j?.user?.id;
  if (!r.ok || typeof id !== "string") {
    await anotar(email, "codigo", false);
    if (r.status >= 500) console.error("[entrada] Supabase verify", r.status, r.j);
    return { ok: false, mensaje: "Código incorrecto o vencido." };
  }
  await anotar(email, "codigo", true);
  return { id };
}
