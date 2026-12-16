import "server-only";
import { EventEmitter } from "node:events";
import { Client } from "pg";
import { sslBase } from "./db";

// Una conexión que escucha los avisos de la base (LISTEN/NOTIFY) y los reparte
// a las pantallas abiertas. En Supabase requiere la conexión directa (puerto 5432),
// no el pooler de transacciones.
const g = globalThis as unknown as { eventos?: EventEmitter; escuchando?: Promise<void> };
export const eventos = g.eventos ?? (g.eventos = new EventEmitter().setMaxListeners(500));

async function conectar(): Promise<void> {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: sslBase });
  c.on("notification", (n) => eventos.emit("cambio", n.channel));
  c.on("error", () => {});
  c.on("end", () => {
    g.escuchando = undefined;
    setTimeout(() => void escuchar(), 3000); // reconecta si se cae
  });
  await c.connect();
  await c.query("listen alertas_panico");
  await c.query("listen accesos");
}

export function escuchar() {
  if (!g.escuchando) g.escuchando = conectar().catch(() => { g.escuchando = undefined; });
  return g.escuchando;
}
