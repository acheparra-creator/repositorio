import Link from "next/link";
import { exigirRol } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { hora } from "@/lib/formato";
import { ActivarAvisos } from "@/components/ActivarAvisos";
import { CerrarSesion } from "@/components/CerrarSesion";
import { Escaner } from "./Escaner";
import { AlarmaCaseta } from "./AlarmaCaseta";
import { EntradaManual } from "./EntradaManual";
import { RefrescarEnVivo } from "./RefrescarEnVivo";

type Acceso = { id: string; ocurrio_el: Date; nombre: string; numero: string | null; metodo: string; resultado: string; motivo_rechazo: string | null };

export default async function Caseta() {
  const u = await exigirRol("guardia");
  const { accesos, unidades } = await comoUsuario(u.id, async (db) => ({
    unidades: (await db.query("select id, numero from unidades order by numero::int")).rows,
    accesos: (await db.query<Acceso>(
      `select a.id, a.ocurrio_el, a.nombre, un.numero, a.metodo, a.resultado, a.motivo_rechazo
       from accesos a left join unidades un on un.id = a.unidad_id
       where a.ocurrio_el >= (date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City')
       order by a.ocurrio_el desc limit 100`,
    )).rows,
  }));
  return (
    <div className="min-h-dvh bg-caseta-bg text-caseta-text">
      <header className="flex items-center justify-between px-5 py-3">
        <p className="text-[22px] font-bold">Caseta</p>
        <div className="flex items-center gap-2">
          <Link href="/reportes/nuevo" className="btn text-caseta-text-muted" data-testid="caseta-reportar">Reportar algo</Link>
        </div>
      </header>
      {/* Fuera de los contenedores con espaciado: la alarma debe cubrir toda la pantalla. */}
      <div className="mx-auto max-w-[1100px] px-5"><AlarmaCaseta /></div>
      <main className="mx-auto grid max-w-[1100px] gap-6 p-5 lg:grid-cols-2">
        <div className="space-y-4">
          <Escaner />
          <EntradaManual unidades={unidades} />
        </div>
        <RefrescarEnVivo />
        <section>
          <h2 className="mb-3 text-[22px] font-bold">Bitácora de hoy</h2>
          {accesos.length === 0 ? (
            <p className="text-caseta-text-muted">Sin movimientos todavía.</p>
          ) : (
            <table className="w-full text-left" data-testid="bitacora">
              <thead className="text-[15px] text-caseta-text-muted">
                <tr><th className="py-2">Hora</th><th>Nombre</th><th>Casa</th><th>Resultado</th></tr>
              </thead>
              <tbody>
                {accesos.map((a) => (
                  <tr key={a.id} className="border-t border-caseta-surface">
                    <td className="py-2.5">{hora(a.ocurrio_el)}</td>
                    <td>{a.nombre === "desconocido" ? "Desconocido" : a.nombre}{a.metodo === "manual" ? " (manual)" : ""}</td>
                    <td>{a.numero ?? "—"}</td>
                    <td className={a.resultado === "permitido" ? "font-bold text-success-soft" : "font-bold text-danger-soft"}>
                      {a.resultado === "permitido" ? "✓ Permitido" : `✕ ${a.motivo_rechazo}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
      <footer className="mx-auto max-w-[1100px] space-y-6 px-5 pb-6">
        <ActivarAvisos llavePublica={process.env.VAPID_PUBLIC_KEY ?? null} />
        <CerrarSesion className="text-caseta-text-muted" />
      </footer>
    </div>
  );
}
