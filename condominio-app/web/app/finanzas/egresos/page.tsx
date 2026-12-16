import { exigirRol } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { esMes, nombreMes, pesos, rangoMes } from "@/lib/dinero";
import { hoyLocal } from "@/lib/formato";
import { Encabezado } from "@/components/Encabezado";
import { COLUMNAS_EGRESO, ListaEgresos, type Egreso } from "@/components/ListaEgresos";
import { Pestanas } from "../Pestanas";
import { FormularioEgreso } from "./FormularioEgreso";

export default async function Egresos({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const u = await exigirRol("admin", "comite");
  const q = await searchParams;
  const hoy = hoyLocal();
  const mes = esMes(q.mes) ? q.mes : hoy.slice(0, 7);
  const { desde, hasta } = rangoMes(mes);
  const egresos = await comoUsuario(u.id, async (db) => (await db.query<Egreso>(
    `select ${COLUMNAS_EGRESO} from egresos where pagado_el between $1 and $2 order by pagado_el desc, created_at desc`, [desde, hasta])).rows);
  const total = egresos.reduce((s, e) => s + Number(e.monto_centavos), 0);
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Gastos</h1>
        <Pestanas actual="/finanzas/egresos" admin={u.rol === "admin"} />
        {u.rol === "admin" && <FormularioEgreso hoy={hoy} />}
        <form className="flex items-end gap-3">
          <div className="flex-1">
            <label htmlFor="mes" className="field-label">Mes</label>
            <input id="mes" name="mes" type="month" defaultValue={mes} className="field-input" />
          </div>
          <button className="btn btn-secondary">Ver</button>
        </form>
        <h2 className="text-[22px] font-bold">Gastos de {nombreMes(mes)}: {pesos(total)}</h2>
        <ListaEgresos egresos={egresos} />
      </main>
    </>
  );
}
