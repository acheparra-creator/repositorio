import { exigirRol } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fecha, hoyLocal } from "@/lib/formato";
import { ajustes, ESTADO_CARGO, type Cargo } from "@/lib/finanzas";
import { Encabezado } from "@/components/Encabezado";
import { FormAccion } from "@/components/FormAccion";
import { Pestanas } from "../Pestanas";
import { cancelarCargo, crearCargo, emitirCuotas, registrarPago } from "../actions";

export default async function Cargos({ searchParams }: { searchParams: Promise<{ casa?: string }> }) {
  const u = await exigirRol("admin");
  const { casa } = await searchParams;
  const hoy = hoyLocal();
  const d = await comoUsuario(u.id, async (db) => ({
    a: await ajustes(db),
    unidades: (await db.query<{ id: string; numero: string }>("select id, numero from unidades order by numero::int")).rows,
    cargos: (await db.query<Cargo>(
      `select id, unidad_id, numero, tipo, concepto, monto_centavos, pendiente_centavos, vence_el, estado
       from cargos_estado where ($1::text is null or numero = $1) and estado <> 'cancelado'
       order by created_at desc, numero::int limit 80`, [casa ?? null])).rows,
  }));
  const cuota = Number(d.a?.cuota_centavos ?? 0);
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Cuotas y cargos</h1>
        <Pestanas actual="/finanzas/cargos" admin />

        <section className="card space-y-3">
          <h2 className="text-[22px] font-bold">Cuota del mes</h2>
          {cuota > 0 ? (
            <FormAccion accion={emitirCuotas} boton="Emitir cuotas" testid="emitir">
              <p className="text-text-muted">{pesos(cuota)} a cada una de las {d.unidades.length} casas, vence el día {d.a?.dia_vence}. Si el mes ya se emitió, no se duplica.</p>
              <label htmlFor="mes" className="field-label">Mes</label>
              <input id="mes" name="mes" type="month" required defaultValue={hoy.slice(0, 7)} className="field-input" />
            </FormAccion>
          ) : <p className="rounded-[12px] bg-warning-soft p-3 text-warning">Primero define el monto en Ajustes.</p>}
        </section>

        <section className="card space-y-3">
          <h2 className="text-[22px] font-bold">Cargo extraordinario o multa</h2>
          <FormAccion accion={crearCargo} boton="Crear cargo" testid="cargo-extra">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="tipo" className="field-label">Tipo</label>
                <select id="tipo" name="tipo" className="field-input">
                  <option value="extraordinaria">Cuota extraordinaria</option>
                  <option value="multa">Multa</option>
                  <option value="otro">Otro</option>
                </select>
              </div>
              <div>
                <label htmlFor="monto-extra" className="field-label">Monto por casa</label>
                <input id="monto-extra" name="monto" required inputMode="decimal" className="field-input" />
              </div>
            </div>
            <div>
              <label htmlFor="concepto" className="field-label">Concepto</label>
              <input id="concepto" name="concepto" required minLength={3} placeholder="Pintura de fachada" className="field-input" />
            </div>
            <div>
              <label htmlFor="vence" className="field-label">Vence el</label>
              <input id="vence" name="vence" type="date" required defaultValue={hoy} className="field-input" />
            </div>
            <fieldset>
              <legend className="field-label">Casas</legend>
              <label className="mb-2 flex min-h-12 items-center gap-3 font-semibold">
                <input type="checkbox" name="todas" className="size-6" /> Todas las casas
              </label>
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
                {d.unidades.map((x) => (
                  <label key={x.id} className="flex min-h-12 items-center justify-center gap-1 rounded-[12px] border border-border has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
                    <input type="checkbox" name="casas" value={x.id} className="sr-only" aria-label={`Casa ${x.numero}`} />{x.numero}
                  </label>
                ))}
              </div>
            </fieldset>
          </FormAccion>
        </section>

        <section className="card space-y-3">
          <h2 className="text-[22px] font-bold">Registrar un pago recibido</h2>
          <p className="text-text-muted">Para efectivo o una transferencia sin comprobante en la app. Queda aprobado.</p>
          <FormAccion accion={registrarPago} boton="Registrar pago" testid="pago-admin">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="unidad" className="field-label">Casa</label>
                <select id="unidad" name="unidad" className="field-input">
                  {d.unidades.map((x) => <option key={x.id} value={x.id}>Casa {x.numero}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="monto-pago" className="field-label">Monto</label>
                <input id="monto-pago" name="monto" required inputMode="decimal" className="field-input" />
              </div>
              <div>
                <label htmlFor="fecha-pago" className="field-label">Fecha</label>
                <input id="fecha-pago" name="fecha" type="date" required max={hoy} defaultValue={hoy} className="field-input" />
              </div>
              <div>
                <label htmlFor="metodo" className="field-label">Método</label>
                <select id="metodo" name="metodo" className="field-input">
                  <option value="efectivo">Efectivo</option>
                  <option value="transferencia">Transferencia</option>
                  <option value="deposito">Depósito</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="ref-pago" className="field-label">Recibo o referencia (opcional)</label>
              <input id="ref-pago" name="referencia" maxLength={80} className="field-input" />
            </div>
          </FormAccion>
        </section>

        <section>
          <div className="mb-2 flex items-end justify-between gap-3">
            <h2 className="text-[22px] font-bold">Cargos recientes</h2>
            <form className="flex gap-2">
              <label htmlFor="filtro" className="sr-only">Casa</label>
              <select id="filtro" name="casa" defaultValue={casa ?? ""} className="field-input w-32">
                <option value="">Todas</option>
                {d.unidades.map((x) => <option key={x.id} value={x.numero}>Casa {x.numero}</option>)}
              </select>
              <button className="btn btn-secondary">Filtrar</button>
            </form>
          </div>
          <ul className="card divide-y divide-border p-0" data-testid="cargos-admin">
            {d.cargos.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">Casa {c.numero} · {c.concepto}</p>
                  <p className="text-[15px] text-text-muted">{pesos(c.monto_centavos)} · vence {fecha(c.vence_el)} · <span className={`badge ${ESTADO_CARGO[c.estado].cls}`}>{ESTADO_CARGO[c.estado].txt}</span></p>
                </div>
                <FormAccion accion={cancelarCargo} boton="Cancelar" variante="secondary" className="w-32 shrink-0 space-y-1"
                  confirmar={`¿Cancelar «${c.concepto}» de la casa ${c.numero}?`}>
                  <input type="hidden" name="cargo" value={c.id} />
                </FormAccion>
              </li>
            ))}
            {d.cargos.length === 0 && <li className="px-5 py-3 text-text-muted">Sin cargos.</li>}
          </ul>
        </section>
      </main>
    </>
  );
}
