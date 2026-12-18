// Íconos de línea propios, en un solo trazo para que se lean igual en claro y oscuro.
const TRAZOS = {
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2M20 14v2M14 18v2M18 20h2M17 17h.01",
  trabajador: "M5 8.5h14M7 8.5a5 5 0 0 1 10 0M12 3.5v2.5M8 8.5v1.5a4 4 0 0 0 8 0V8.5M4.5 21a7.5 7.5 0 0 1 15 0",
  pases: "M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v10",
  aviso: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  reporte: "M5 4h14v12H11l-4 4v-4H5zM12 7v4M12 13.2v.1",
  casa: "M3 11l9-7 9 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  cuenta: "M4 6h16v12H4zM4 10h16M7 14.5h4",
  personas: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 6.5M17.5 14.5A6 6 0 0 1 21 20",
  finanzas: "M4 20h16M7 20v-7M12 20V5M17 20V10",
} as const;
export type NombreIcono = keyof typeof TRAZOS;

export function Icono({ n, className = "size-7" }: { n: NombreIcono; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={TRAZOS[n]} />
    </svg>
  );
}
