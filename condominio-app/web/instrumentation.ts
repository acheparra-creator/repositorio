// Al arrancar en Vercel (producción), si la configuración es peligrosa la app no arranca
// y el motivo aparece en los registros (Logs) de Vercel.
import { problemasDeConfig } from "./lib/revisarConfig";

export function register() {
  if (process.env.VERCEL_ENV !== "production") return;
  const p = problemasDeConfig(process.env);
  if (p.length) throw new Error("Configuración de producción incompleta:\n- " + p.join("\n- "));
}
