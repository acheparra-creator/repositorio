import Link from "next/link";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fecha } from "@/lib/formato";
import { ajustes, COLUMNAS_PAGO, ESTADO_CARGO, ESTADO_PAGO, METODOS, type Cargo, type Pago } from "@/lib/finanzas";
import { Encabezado } from "@/components/Encabezado";

export default async function EstadoDeCuenta({ searchParams }: { searchParams: Promise<{ casa?: string }> }) {
  const u = await usuarioActual();
  const { casa } = await searchParams;
  const unidad = u.unidades.find((x) => x.numero === casa) ?? u.unidades[0];
  if (!unidad) {
    return (<><Encabezado u={u} volver="/" /><main className="mx-auto max-w-[720px] p-5"><p className="card">Tu cuenta no tiene casa asignada.</p></main></>);
  }
  const d = await comoUsuario(u.id, async (db) => ({
    saldo: (await db.query<{ saldo_centavos: string }>("select saldo_centavos from saldos_unidad where unidad_id = $1", [unidad.id])).rows[0],
    ref: (await db.query<{ referencia_pago: string | null }>("select referencia_pago from unidades where id = $1", [unidad.id])).rows[0],
    banco: await ajustes(db),
    cargos: (await db.query<Cargo>(
      `select id, unidad_id, numero, tipo, concepto, monto_centavos, pendiente_centavos, vence_el, estado
       from cargos_estado where unidad_id = $1 and estado <> 'cancelado' order by vence_el desc limit 24`, [unidad.id])).rows,
    pagos: (await db.query<Pago>(
      `select ${COLUMNAS_PAGO} from pagos p join unidades u on u.id = p.unidad_id
       where p.unidad_id = $1 order by p.pagado_el desc, p.created_at desc limit 24`, [unidad.id])).rows,
  }));
  const saldo = Number(d.saldo?.saldo_centavos ?? 0);
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Estado de cuenta</h1>
        {u.unidades.length > 1 && (
          <nav className="flex gap-2" aria-label="Elegir casa">
            {u.unidades.map((x) => (
              <Link key={x.id} href={`/cuenta?casa=${x.numero}`} aria-current={x.id === unidad.id ? "page" : undefined}
                className={`btn ${x.id === unidad.id ? "btn-primary" : "btn-secondary"}`}>Casa {x.numero}</Link>
            ))}
          </nav>
        )}
        <section className="card" data-testid="saldo">
          <p className="text-text-muted">Casa {unidad.numero}</p>
          {saldo > 0 ? (
            <p className="text-[34px] font-bold text-danger">Debes {pesos(saldo)}</p>
          ) : saldo < 0 ? (
            <p className="text-[34px] font-bold text-success">A tu favor {pesos(-saldo)}</p>
          ) : (
            <p className="text-[34px] font-bold text-success">Estás al corriente</p>
          )}
          <Link href={`/cuenta/pagar?casa=${unidad.numero}`} className="btn btn-primary btn-lg mt-4 w-full">Avisar que ya pagué</Link>
        </section>

        {d.banco?.clabe && (
          <section className="card space-y-1">
            <h2 className="text-[22px] font-bold">Para transferir</h2>
            <p>Banco: <strong>{d.banco.banco}</strong></p>
            <p>CLABE: <strong className="font-mono tracking-wide" data-testid="clabe">{d.banco.clabe}</strong></p>
            <p>A nombre de: <strong>{d.banco.titular_cuenta}</strong></p>
            {d.ref?.referencia_pago && <p>Referencia o concepto: <strong>{d.ref.referencia_pago}</strong></p>}
          </section>
        )}

        <section>
          <h2 className="mb-2 text-[22px] font-bold">Cargos</h2>
          {d.cargos.length === 0 ? <p className="card text-text-muted">Sin cargos.</p> : (
            <ul className="card divide-y divide-border p-0" data-testid="cargos">
              {d.cargos.map((c) => {
                const e = ESTADO_CARGO[c.estado];
                return (
                  <li key={c.id} className="flex items-start justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{c.concepto}</p>
                      <p className="text-[15px] text-text-muted">Vence {fecha(c.vence_el)}
                        {c.estado === "parcial" || (c.estado === "vencido" && c.pendiente_centavos !== c.monto_centavos)
                          ? ` · faltan ${pesos(c.pendiente_centavos)}` : ""}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{pesos(c.monto_centavos)}</p>
                      <span className={`badge ${e.cls}`}>{e.txt}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-2 text-[22px] font-bold">Pagos</h2>
          {d.pagos.length === 0 ? <p className="card text-text-muted">Aún no hay pagos registrados.</p> : (
            <ul className="card divide-y divide-border p-0" data-testid="pagos">
              {d.pagos.map((p) => {
                const e = ESTADO_PAGO[p.estado];
                return (
                  <li key={p.id} className="px-5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{pesos(p.monto_centavos)}</p>
                        <p className="text-[15px] text-text-muted">{fecha(p.pagado_el)} · {METODOS[p.metodo]}{p.referencia ? ` · ${p.referencia}` : ""}</p>
                      </div>
                      <span className={`badge ${e.cls}`}>{e.txt}</span>
                    </div>
                    {p.estado === "rechazado" && p.motivo_rechazo && (
                      <p className="mt-2 rounded-[12px] bg-danger-soft p-3 text-danger">Motivo: {p.motivo_rechazo}</p>
                    )}
                    {p.tiene_comprobante && (
                      <a href={`/api/pagos/${p.id}/comprobante`} target="_blank" className="btn btn-ghost -ml-3 mt-1 px-3">Ver comprobante</a>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <Link href="/transparencia" className="btn btn-secondary w-full">Ingresos y gastos del condominio</Link>
      </main>
    </>
  );
}
