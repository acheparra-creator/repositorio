import Link from "next/link";
import { exigirRol } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { esMes, nombreMes, pesos, rangoMes } from "@/lib/dinero";
import { fecha, hoyLocal } from "@/lib/formato";
import { COLUMNAS_PAGO, METODOS, type Pago } from "@/lib/finanzas";
import { Encabezado } from "@/components/Encabezado";
import { FormAccion } from "@/components/FormAccion";
import { Pestanas } from "./Pestanas";
import { revisarPago } from "./actions";

type Resumen = { ingresos_centavos: string; egresos_centavos: string; emitido_centavos: string;
  adeudo_vencido_centavos: string; casas_con_adeudo: number; por_revisar: number };

export default async function Finanzas({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const u = await exigirRol("admin", "comite");
  const admin = u.rol === "admin";
  const q = await searchParams;
  const mes = esMes(q.mes) ? q.mes : hoyLocal().slice(0, 7);
  const { desde, hasta } = rangoMes(mes);
  const d = await comoUsuario(u.id, async (db) => ({
    r: (await db.query<Resumen>("select * from resumen_finanzas($1, $2)", [desde, hasta])).rows[0],
    pendientes: (await db.query<Pago & { subio: string | null }>(
      `select ${COLUMNAS_PAGO}, pr.nombre as subio from pagos p join unidades u on u.id = p.unidad_id
       left join perfiles pr on pr.id = p.subido_por where p.estado = 'pendiente' order by p.created_at`)).rows,
    morosos: (await db.query<{ numero: string; adeudo: string; cargos: number; desde: string }>(
      `select numero, sum(pendiente_centavos)::bigint adeudo, count(*)::int cargos, min(vence_el) desde
       from cargos_estado where estado = 'vencido' group by numero order by sum(pendiente_centavos) desc, numero::int`)).rows,
  }));
  const balance = Number(d.r.ingresos_centavos) - Number(d.r.egresos_centavos);
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Finanzas</h1>
        <Pestanas actual="/finanzas" admin={admin} />

        <form className="flex items-end gap-3">
          <div className="flex-1">
            <label htmlFor="mes" className="field-label">Mes</label>
            <input id="mes" name="mes" type="month" defaultValue={mes} className="field-input" />
          </div>
          <button className="btn btn-secondary">Ver</button>
        </form>

        <section className="grid grid-cols-2 gap-3" data-testid="resumen">
          <div className="card"><p className="text-text-muted">Ingresos</p><p className="text-[24px] font-bold text-success">{pesos(d.r.ingresos_centavos)}</p></div>
          <div className="card"><p className="text-text-muted">Gastos</p><p className="text-[24px] font-bold">{pesos(d.r.egresos_centavos)}</p></div>
          <div className="card"><p className="text-text-muted">Balance de {nombreMes(mes)}</p><p className={`text-[24px] font-bold ${balance < 0 ? "text-danger" : ""}`}>{pesos(balance)}</p></div>
          <div className="card"><p className="text-text-muted">Adeudo vencido hoy</p><p className="text-[24px] font-bold text-danger">{pesos(d.r.adeudo_vencido_centavos)}</p>
            <p className="text-[15px] text-text-muted">{d.r.casas_con_adeudo} casa{d.r.casas_con_adeudo === 1 ? "" : "s"}</p></div>
        </section>
        <div className="flex flex-wrap gap-2">
          {["ingresos", "egresos", "morosidad"].map((t) => (
            <a key={t} href={`/api/reportes/${t}?mes=${mes}`} className="btn btn-secondary">Descargar {t} (CSV)</a>
          ))}
        </div>

        <section>
          <h2 className="mb-2 text-[22px] font-bold">Comprobantes por revisar ({d.pendientes.length})</h2>
          {d.pendientes.length === 0 ? <p className="card text-text-muted">Nada pendiente.</p> : (
            <ul className="space-y-3" data-testid="por-revisar">
              {d.pendientes.map((p) => (
                <li key={p.id} className="card space-y-3" data-testid={`pago-${p.numero}`}>
                  <div>
                    <p className="text-[22px] font-bold">Casa {p.numero} · {pesos(p.monto_centavos)}</p>
                    <p className="text-text-muted">{fecha(p.pagado_el)} · {METODOS[p.metodo]}{p.referencia ? ` · ${p.referencia}` : ""}</p>
                    {p.subio && <p className="text-[15px] text-text-muted">Lo subió {p.subio}</p>}
                  </div>
                  {p.tiene_comprobante && <a href={`/api/pagos/${p.id}/comprobante`} target="_blank" className="btn btn-secondary w-full">Ver comprobante</a>}
                  {admin && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormAccion accion={revisarPago} boton="Aprobar" className="space-y-2">
                        <input type="hidden" name="pago" value={p.id} />
                        <input type="hidden" name="decision" value="aprobar" />
                      </FormAccion>
                      <FormAccion accion={revisarPago} boton="Rechazar" variante="secondary" className="space-y-2">
                        <input type="hidden" name="pago" value={p.id} />
                        <input type="hidden" name="decision" value="rechazar" />
                        <label className="sr-only" htmlFor={`motivo-${p.id}`}>Motivo del rechazo</label>
                        <input id={`motivo-${p.id}`} name="motivo" placeholder="Motivo del rechazo" className="field-input" />
                      </FormAccion>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-2 text-[22px] font-bold">Casas con adeudo vencido</h2>
          {d.morosos.length === 0 ? <p className="card text-text-muted">Todas al corriente.</p> : (
            <ul className="card divide-y divide-border p-0" data-testid="morosidad">
              {d.morosos.map((m) => (
                <li key={m.numero} className="flex justify-between gap-3 px-5 py-3">
                  <span>Casa {m.numero} <span className="text-[15px] text-text-muted">· {m.cargos} cargo{m.cargos === 1 ? "" : "s"} desde {fecha(m.desde)}</span></span>
                  <strong className="text-danger">{pesos(m.adeudo)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
        {admin && <Link href="/finanzas/cargos" className="btn btn-secondary w-full">Registrar un pago en efectivo</Link>}
      </main>
    </>
  );
}
