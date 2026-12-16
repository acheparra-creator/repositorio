import { exigirRol } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { esMes, nombreMes, pesos, rangoMes } from "@/lib/dinero";
import { hoyLocal } from "@/lib/formato";
import { Encabezado } from "@/components/Encabezado";
import { COLUMNAS_EGRESO, ListaEgresos, type Egreso } from "@/components/ListaEgresos";

// Lo que cualquier vecino puede ver: totales del mes y cada gasto con su factura.
// No muestra pagos ni adeudos de ninguna casa en particular.
export default async function Transparencia({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const u = await exigirRol("residente", "comite", "admin");
  const q = await searchParams;
  const mes = esMes(q.mes) ? q.mes : hoyLocal().slice(0, 7);
  const { desde, hasta } = rangoMes(mes);
  const d = await comoUsuario(u.id, async (db) => ({
    r: (await db.query<{ ingresos_centavos: string; egresos_centavos: string; adeudo_vencido_centavos: string; casas_con_adeudo: number }>(
      "select * from resumen_finanzas($1, $2)", [desde, hasta])).rows[0],
    egresos: (await db.query<Egreso>(
      `select ${COLUMNAS_EGRESO} from egresos where pagado_el between $1 and $2 order by pagado_el desc`, [desde, hasta])).rows,
  }));
  const balance = Number(d.r.ingresos_centavos) - Number(d.r.egresos_centavos);
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Ingresos y gastos</h1>
        <form className="flex items-end gap-3">
          <div className="flex-1">
            <label htmlFor="mes" className="field-label">Mes</label>
            <input id="mes" name="mes" type="month" defaultValue={mes} className="field-input" />
          </div>
          <button className="btn btn-secondary">Ver</button>
        </form>
        <section className="grid grid-cols-2 gap-3" data-testid="resumen">
          <div className="card"><p className="text-text-muted">Cobrado</p><p className="text-[24px] font-bold text-success">{pesos(d.r.ingresos_centavos)}</p></div>
          <div className="card"><p className="text-text-muted">Gastado</p><p className="text-[24px] font-bold">{pesos(d.r.egresos_centavos)}</p></div>
          <div className="card col-span-2"><p className="text-text-muted">Balance de {nombreMes(mes)}</p>
            <p className={`text-[24px] font-bold ${balance < 0 ? "text-danger" : ""}`}>{pesos(balance)}</p>
            <p className="text-[15px] text-text-muted">Hoy {d.r.casas_con_adeudo} casa{d.r.casas_con_adeudo === 1 ? "" : "s"} con pagos vencidos, por {pesos(d.r.adeudo_vencido_centavos)} en total.</p>
          </div>
        </section>
        <h2 className="text-[22px] font-bold">En qué se gastó</h2>
        <ListaEgresos egresos={d.egresos} />
      </main>
    </>
  );
}
