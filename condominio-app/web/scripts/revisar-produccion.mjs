// Revisa .env.produccion antes de copiarlo a Vercel. No muestra ningún valor.
//   node scripts/revisar-produccion.mjs [.env.produccion]    (Node 22.18 o más nuevo)
import { readFileSync } from "node:fs";
const archivo = process.argv[2] ?? ".env.produccion";
const env = {};
for (const linea of readFileSync(archivo, "utf8").split(/\r?\n/)) {
  const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
process.removeAllListeners("warning"); // aviso de Node al leer TypeScript; no aplica
const { problemasDeConfig } = await import("../lib/revisarConfig.ts");
const p = problemasDeConfig(env);
if (p.length) { console.log(`✕ ${archivo}: ${p.length} pendiente(s)\n- ` + p.join("\n- ")); process.exit(1); }
console.log(`✓ ${archivo} completo. Copia cada variable a Vercel (Settings → Environment Variables).`);
