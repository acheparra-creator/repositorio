// Horas "HH:MM" cada 30 minutos entre dos horas (incluye ambas).
export function medias(desde: string, hasta: string) {
  const a = min(desde), b = min(hasta), out: string[] = [];
  for (let m = Math.ceil(a / 30) * 30; m <= b; m += 30) out.push(hhmm(m));
  return out;
}
export const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

// Huecos libres del día entre la apertura y el cierre.
export function libres(abre: string, cierra: string, ocupados: { desde: string; hasta: string }[]) {
  const out: { desde: string; hasta: string }[] = [];
  let t = min(abre);
  for (const o of [...ocupados].sort((x, y) => min(x.desde) - min(y.desde))) {
    if (min(o.desde) > t) out.push({ desde: hhmm(t), hasta: o.desde });
    t = Math.max(t, min(o.hasta));
  }
  if (t < min(cierra)) out.push({ desde: hhmm(t), hasta: hhmm(min(cierra)) });
  return out;
}

export function sumarDias(dia: string, n: number) {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

export function diaLargo(dia: string) {
  const [a, m, d] = dia.split("-").map(Number);
  return new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(a, m - 1, d)));
}
