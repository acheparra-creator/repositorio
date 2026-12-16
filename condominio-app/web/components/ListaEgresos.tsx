import { pesos } from "@/lib/dinero";
import { fecha } from "@/lib/formato";

export type Egreso = { id: string; concepto: string; categoria: string; proveedor: string | null;
  monto_centavos: string; pagado_el: string; tiene_factura: boolean };

export const COLUMNAS_EGRESO = "id, concepto, categoria, proveedor, monto_centavos, pagado_el, factura is not null as tiene_factura";

export function ListaEgresos({ egresos }: { egresos: Egreso[] }) {
  if (egresos.length === 0) return <p className="card text-text-muted">Sin gastos en este mes.</p>;
  return (
    <ul className="card divide-y divide-border p-0" data-testid="egresos">
      {egresos.map((e) => (
        <li key={e.id} className="px-5 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">{e.concepto}</p>
              <p className="text-[15px] text-text-muted">{fecha(e.pagado_el)} · {e.categoria}{e.proveedor ? ` · ${e.proveedor}` : ""}</p>
            </div>
            <p className="shrink-0 font-bold">{pesos(e.monto_centavos)}</p>
          </div>
          {e.tiene_factura && <a href={`/api/egresos/${e.id}/factura`} target="_blank" className="btn btn-ghost -ml-3 mt-1 px-3">Ver factura</a>}
        </li>
      ))}
    </ul>
  );
}
