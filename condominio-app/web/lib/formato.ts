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
