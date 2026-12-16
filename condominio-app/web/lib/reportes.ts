export const CATEGORIAS_REPORTE = [
  { valor: "mantenimiento", nombre: "Mantenimiento" },
  { valor: "seguridad", nombre: "Seguridad" },
  { valor: "queja", nombre: "Queja" },
  { valor: "sugerencia", nombre: "Sugerencia" },
  { valor: "otro", nombre: "Otro" },
] as const;

export const ESTADOS_REPORTE = {
  abierto: { nombre: "Abierto", clase: "bg-warning-soft text-warning" },
  en_proceso: { nombre: "En proceso", clase: "bg-accent-soft text-accent" },
  cerrado: { nombre: "Cerrado", clase: "bg-success-soft text-success" },
} as const;

export type EstadoReporte = keyof typeof ESTADOS_REPORTE;
export const MAX_FOTOS = 3;           // por envío desde el teléfono (la base acepta hasta 6)
export const MAX_FOTO = 512 * 1024;   // igual que en la base

export const nombreCategoria = (c: string) => CATEGORIAS_REPORTE.find((x) => x.valor === c)?.nombre ?? c;

// Los mensajes de la base vienen en minúscula y sin punto.
export const frase = (m: string) => (m.charAt(0).toUpperCase() + m.slice(1)).replace(/([^.!?])$/, "$1.");
