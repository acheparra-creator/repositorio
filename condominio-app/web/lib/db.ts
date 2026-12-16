import "server-only";
import { Pool, types, type PoolClient } from "pg";

// Columnas `date` como texto YYYY-MM-DD: sin conversión de zona que mueva el día.
types.setTypeParser(1082, (v) => v);

// Una sola conexión a Postgres (Supabase en producción, local en desarrollo).
// Toda consulta de un usuario corre como rol `authenticated` con su id en
// el JWT simulado, igual que en Supabase: así la Row Level Security decide.
// En producción: certificado de Supabase (Settings > Database > SSL Configuration)
// en DATABASE_CA, para cifrar y verificar la conexión.
// Sin certificado, fuera de la máquina local la conexión va cifrada igual (sin verificar el servidor).
const esLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "");
export const sslBase = process.env.DATABASE_CA
  ? { ca: process.env.DATABASE_CA.replace(/\\n/g, "\n") }
  : esLocal ? undefined : { rejectUnauthorized: false };

const globalForPool = globalThis as unknown as { pool?: Pool };
export const pool =
  globalForPool.pool ??
  new Pool({ connectionString: process.env.DATABASE_URL, max: 5, ssl: sslBase });
if (process.env.NODE_ENV !== "production") globalForPool.pool = pool;

export async function comoUsuario<T>(
  userId: string,
  fn: (db: PoolClient) => Promise<T>,
): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("set local role authenticated");
    await db.query(
      "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
      [userId, JSON.stringify({ sub: userId, role: "authenticated" })],
    );
    const result = await fn(db);
    await db.query("commit");
    return result;
  } catch (e) {
    await db.query("rollback").catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}

// Mensaje legible de un error lanzado por una función SQL (raise exception).
export function mensajeError(e: unknown): string {
  // 23P01: dos reservas activas en el mismo horario (restricción de exclusión)
  if (e && typeof e === "object" && "code" in e && (e as { code?: string }).code === "23P01")
    return "Ese horario ya está ocupado. Elige otro.";
  if (e && typeof e === "object" && "message" in e) return String((e as Error).message);
  return "Ocurrió un error";
}
