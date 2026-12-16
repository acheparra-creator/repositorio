// Carga el padrón desde la terminal. Lo normal es hacerlo en la app: Administración → Cargar el padrón.
// Usa la misma revisión (lib/padron.ts). El archivo real NUNCA va a git.
//
//   node scripts/importar-padron.mjs padron.csv            # solo revisa; no cambia nada
//   node scripts/importar-padron.mjs padron.csv --aplicar  # crea cuentas, perfiles y casas
//
// Requiere Node 22.18 o más nuevo. Variables: DATABASE_URL (Session pooler) y, para crear las
// cuentas de acceso, SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY. Sin Supabase solo funciona contra
// una base local. Repetirlo es seguro: quien ya está dado de alta se salta.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
process.removeAllListeners("warning"); // aviso de Node al leer TypeScript; no aplica
const { revisarPadron } = await import("../lib/padron.ts");
const require = createRequire(import.meta.url);
const pg = require("pg");

const [archivo, ...banderas] = process.argv.slice(2);
const aplicar = banderas.includes("--aplicar");
if (!archivo) { console.log("Uso: node scripts/importar-padron.mjs padron.csv [--aplicar]"); process.exit(2); }

const url = process.env.DATABASE_URL;
if (!url) { console.log("✕ Falta DATABASE_URL."); process.exit(1); }
const conSupabase = !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
if (!conSupabase && !local) { console.log("✕ Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY para crear las cuentas."); process.exit(1); }

// Igual que lib/db.ts: con DATABASE_CA verifica al servidor; sin él, cifra sin verificar.
const ssl = process.env.DATABASE_CA ? { ca: process.env.DATABASE_CA.replace(/\\n/g, "\n") } : local ? false : { rejectUnauthorized: false };
const db = new pg.Client({ connectionString: url, ssl });
await db.connect();
try {
  const q = async (sql) => (await db.query(sql)).rows;
  const base = {
    unidades: (await q("select numero from unidades")).map((r) => r.numero),
    titulares: Object.fromEntries((await q(
      `select u.numero, p.nombre from membresias m join unidades u on u.id = m.unidad_id join perfiles p on p.id = m.perfil_id
       where m.tipo = 'titular' and m.activa`)).map((r) => [r.numero, r.nombre])),
    miembros: await q(`select u.numero casa, p.nombre from membresias m join unidades u on u.id = m.unidad_id
                       join perfiles p on p.id = m.perfil_id where m.activa`),
    staff: await q("select rol, nombre from perfiles where rol <> 'residente'"),
  };
  const r = revisarPadron(readFileSync(archivo, "utf8"), base, conSupabase);
  console.log(`Archivo: ${r.filas} filas → ${r.personas.length} persona(s) por dar de alta.`);
  if (r.yaCargadas.length) console.log(`Ya estaban dadas de alta (se saltan): ${r.yaCargadas.length}.`);
  if (r.sinTitular.length) console.log(`Aviso: ${r.sinTitular.length} casas quedarían sin titular: ${r.sinTitular.join(", ")}`);
  if (r.errores.length) { console.log(`\n✕ ${r.errores.length} problema(s); corrige el archivo y vuelve a correrlo:\n- ` + r.errores.join("\n- ")); process.exitCode = 1; }
  else if (!aplicar) console.log("\n✓ El archivo está bien. Para cargarlo, repite con --aplicar.");
  else {
    let creadas = 0; const fallas = [];
    for (const p of r.personas) {
      let id;
      if (conSupabase) {
        const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/users`, {
          method: "POST", headers: cabeceras(process.env.SUPABASE_SERVICE_ROLE_KEY),
          body: JSON.stringify({ email: p.correo, email_confirm: true }),
        });
        const j = await res.json().catch(() => ({}));
        if (res.status === 422 || j.error_code === "email_exists") { fallas.push(`${p.nombre} (${p.correo}): ese correo ya tiene cuenta`); continue; }
        if (!res.ok || typeof j.id !== "string") { fallas.push(`${p.nombre}: Supabase respondió ${j.msg ?? j.message ?? res.status}`); continue; }
        id = j.id;
      } else {
        id = randomUUID();
        await db.query("insert into auth.users (id) values ($1)", [id]);
      }
      try {
        await db.query("begin");
        await db.query("insert into perfiles (id, nombre, telefono, rol) values ($1, $2, $3, $4)", [id, p.nombre, p.telefono, p.rol]);
        for (const c of p.casas) await db.query("insert into membresias (unidad_id, perfil_id, tipo) select id, $2, $3 from unidades where numero = $1", [c.casa, id, c.tipo]);
        await db.query("commit");
        creadas++;
      } catch (e) {
        await db.query("rollback");
        fallas.push(`${p.nombre}: ${e.message} (su cuenta de acceso quedó creada sin perfil; nadie puede entrar con ella)`);
      }
    }
    console.log(`\n✓ ${creadas} persona(s) dadas de alta.`);
    if (fallas.length) { console.log(`✕ ${fallas.length} no se pudieron:\n- ` + fallas.join("\n- ")); process.exitCode = 1; }
  }
} finally {
  await db.end();
}

// Igual que lib/entrada.ts: las llaves nuevas (sb_…) van solo en apikey.
function cabeceras(llave) {
  const h = { apikey: llave, "Content-Type": "application/json" };
  if (llave.startsWith("eyJ")) h.Authorization = `Bearer ${llave}`;
  return h;
}
