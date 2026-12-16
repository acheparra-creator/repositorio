import Link from "next/link";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { Encabezado } from "@/components/Encabezado";
import { BotonPanico } from "@/components/BotonPanico";
import { AlertasVecinos } from "@/components/AlertasVecinos";
import { ActivarAvisos } from "@/components/ActivarAvisos";
import { comoUsuario } from "@/lib/db";
import { pesos } from "@/lib/dinero";

export default async function Inicio() {
  const u = await usuarioActual();
  if (u.rol === "guardia") redirect("/caseta");
  const casa = u.unidades.map((x) => x.numero).join(" y ");
  const d = await comoUsuario(u.id, async (db) => ({
    saldo: u.unidades.length
      ? Number((await db.query<{ s: string }>("select coalesce(sum(saldo_centavos), 0)::bigint s from saldos_unidad where es_de_unidad(unidad_id)")).rows[0].s)
      : 0,
    sinLeer: (await db.query<{ id: string; titulo: string; importante: boolean }>(
      `select a.id, a.titulo, a.importante from avisos a
       where a.publicado_el > now() - interval '60 days'
         and not exists (select 1 from lecturas_aviso l where l.aviso_id = a.id and l.perfil_id = auth.uid())
       order by a.importante desc, a.publicado_el desc`)).rows,
    reportes: u.rol === "admin" || u.rol === "comite"
      ? (await db.query<{ n: number }>("select count(*)::int n from tickets where estado = 'abierto'")).rows[0].n
      : 0,
  }));
  const saldo = d.saldo;
  const urgente = d.sinLeer.find((a) => a.importante);
  return (
    <>
      <Encabezado u={u} />
      <main className="mx-auto max-w-[720px] space-y-4 p-5">
        <AlertasVecinos />
        {urgente && (
          <Link href={`/avisos/${urgente.id}`} className="card block border-danger bg-danger-soft" data-testid="aviso-importante">
            <span className="badge bg-danger text-on-danger">Aviso importante</span>
            <p className="mt-2 text-[20px] font-bold text-danger">{urgente.titulo}</p>
          </Link>
        )}
        {u.unidades.length > 0 && (
          <>
            <BotonPanico casa={casa} />
            <ActivarAvisos llavePublica={process.env.VAPID_PUBLIC_KEY ?? null} />
            <div className="space-y-3">
              <Link href="/pases/nuevo" className="btn btn-primary btn-lg w-full">Crear pase de visita</Link>
              <Link href="/pases/trabajador" className="btn btn-secondary w-full">Pase de trabajador (con foto)</Link>
              <Link href="/pases" className="btn btn-secondary w-full">Mis pases</Link>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Link href="/avisos" className="btn btn-secondary" data-testid="ir-avisos">
                Avisos{d.sinLeer.length > 0 && <span className="badge bg-accent text-on-accent">{d.sinLeer.length}</span>}
              </Link>
              <Link href="/reservas" className="btn btn-secondary">Reservar</Link>
              <Link href="/reportes" className="btn btn-secondary" data-testid="ir-reportes">Reportes</Link>
              <Link href="/mi-casa" className="btn btn-secondary" data-testid="ir-mi-casa">Mi casa</Link>
            </div>
            <Link href="/cuenta" className="card flex items-center justify-between gap-3" data-testid="resumen-cuenta">
              <span className="font-bold">Estado de cuenta</span>
              <span className={`font-bold ${saldo > 0 ? "text-danger" : "text-success"}`}>
                {saldo > 0 ? `Debes ${pesos(saldo)}` : saldo < 0 ? `A favor ${pesos(-saldo)}` : "Al corriente"} ›
              </span>
            </Link>
          </>
        )}
        {(u.rol === "admin" || u.rol === "comite") && (
          <>
            <Link href="/reportes" className="btn btn-secondary w-full" data-testid="ir-reportes-staff">
              Reportes de vecinos{d.reportes > 0 && <span className="badge bg-warning-soft text-warning">{d.reportes} pendientes</span>}
            </Link>
            <Link href="/finanzas" className="btn btn-secondary w-full">Finanzas: comprobantes, cuotas y gastos</Link>
          </>
        )}
        {u.rol === "admin" && (
          <Link href="/admin" className="btn btn-secondary w-full">Administración: dar de alta residentes</Link>
        )}
        <Link href="/transparencia" className="btn btn-ghost w-full">Ingresos y gastos del condominio</Link>
        {u.unidades.length === 0 && (
          <div className="grid grid-cols-2 gap-3">
            <Link href="/avisos" className="btn btn-secondary">Avisos</Link>
            <Link href="/reservas" className="btn btn-secondary">Reservas</Link>
            {u.rol !== "admin" && u.rol !== "comite" && <Link href="/reportes" className="btn btn-secondary col-span-2">Reportes</Link>}
          </div>
        )}
        <p className="pt-2 text-center"><Link href="/privacidad" className="text-[15px] text-text-muted underline">Aviso de privacidad</Link></p>
      </main>
    </>
  );
}
