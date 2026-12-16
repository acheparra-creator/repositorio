export const ZONA = "America/Mexico_City";

export function fechaHora(d: Date | string) {
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: ZONA, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(new Date(d));
}

export function hora(d: Date | string) {
  return new Intl.DateTimeFormat("es-MX", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" }).format(new Date(d));
}

// Fecha de hoy en la zona del condominio, YYYY-MM-DD (para valores por defecto de formularios).
export function hoyLocal() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());
}

// Fecha sin hora (columnas date): se muestra tal cual, sin mover de día por zona.
export function fecha(d: Date | string) {
  const s = typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
  const [a, m, dia] = s.split("-").map(Number);
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(a, m - 1, dia)));
}
