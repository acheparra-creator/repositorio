import "server-only";
import type { PoolClient } from "pg";

export type Cargo = {
  id: string; unidad_id: string; numero: string; tipo: string; concepto: string;
  monto_centavos: string; pendiente_centavos: string; vence_el: string; estado: string;
};
export type Pago = {
  id: string; unidad_id: string; numero: string; monto_centavos: string; pagado_el: string; metodo: string;
  referencia: string | null; estado: string; motivo_rechazo: string | null; tiene_comprobante: boolean;
  comprobante_tipo: string | null; subio: string | null;
};

// Nunca selecciona los bytes del comprobante: solo si existe.
export const COLUMNAS_PAGO = `p.id, p.unidad_id, u.numero, p.monto_centavos, p.pagado_el, p.metodo, p.referencia,
  p.estado, p.motivo_rechazo, p.comprobante is not null as tiene_comprobante, p.comprobante_tipo`;

export async function ajustes(db: PoolClient) {
  const r = await db.query("select cuota_centavos, dia_vence, banco, clabe, titular_cuenta from ajustes where id = 1");
  return r.rows[0] as { cuota_centavos: string; dia_vence: number; banco: string | null; clabe: string | null; titular_cuenta: string | null } | undefined;
}

export const ESTADO_CARGO: Record<string, { txt: string; cls: string }> = {
  pagado: { txt: "✓ Pagado", cls: "bg-success-soft text-success" },
  parcial: { txt: "◐ Parcial", cls: "bg-warning-soft text-warning" },
  pendiente: { txt: "● Por pagar", cls: "bg-accent-soft text-accent" },
  vencido: { txt: "! Vencido", cls: "bg-danger-soft text-danger" },
  cancelado: { txt: "— Cancelado", cls: "bg-surface text-text-muted" },
};
export const ESTADO_PAGO: Record<string, { txt: string; cls: string }> = {
  pendiente: { txt: "● En revisión", cls: "bg-warning-soft text-warning" },
  aprobado: { txt: "✓ Aprobado", cls: "bg-success-soft text-success" },
  rechazado: { txt: "✕ Rechazado", cls: "bg-danger-soft text-danger" },
};
export const METODOS: Record<string, string> = {
  transferencia: "Transferencia", deposito: "Depósito", efectivo: "Efectivo", tarjeta: "Tarjeta",
};
