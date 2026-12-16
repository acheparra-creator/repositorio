// Dinero siempre en centavos (enteros). pg devuelve bigint como texto.
const fmt = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export function pesos(centavos: number | string | bigint) {
  return fmt.format(Number(centavos) / 100);
}

// "1,250.50" / "1250" / "$1 250,5" → 125050. null si no es un monto válido y positivo.
export function aCentavos(texto: string): number | null {
  let t = texto.replace(/[$\s]/g, "");
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(t)) t = t.replace(/,/g, "");   // miles con coma
  else if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(",", ".");                 // decimal con coma
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [ent, dec = ""] = t.split(".");
  const c = Number(ent) * 100 + Number(dec.padEnd(2, "0"));
  return c > 0 && Number.isSafeInteger(c) && c <= 100_000_000_00 ? c : null;
}

// Primer y último día de un mes "YYYY-MM".
export function rangoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const fin = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${mes}-01`, hasta: `${mes}-${String(fin).padStart(2, "0")}` };
}

export function nombreMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a, m - 1, 15)));
}

export const esMes = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
