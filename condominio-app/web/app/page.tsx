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
  const saldo = u.unidades.length
    ? Number((await comoUsuario(u.id, (db) => db.query<{ s: string }>("select coalesce(sum(saldo_centavos), 0)::bigint s from saldos_unidad where es_de_unidad(unidad_id)"))).rows[0].s)
    : 0;
  return (
    <>
      <Encabezado u={u} />
      <main className="mx-auto max-w-[720px] space-y-4 p-5">
        <AlertasVecinos />
        {u.unidades.length > 0 && (
          <>
            <BotonPanico casa={casa} />
            <ActivarAvisos llavePublica={process.env.VAPID_PUBLIC_KEY ?? null} />
            <div className="space-y-3">
              <Link href="/pases/nuevo" className="btn btn-primary btn-lg w-full">Crear pase de visita</Link>
              <Link href="/pases/trabajador" className="btn btn-secondary w-full">Pase de trabajador (con foto)</Link>
              <Link href="/pases" className="btn btn-secondary w-full">Mis pases</Link>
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
          <Link href="/finanzas" className="btn btn-secondary w-full">Finanzas: comprobantes, cuotas y gastos</Link>
        )}
        {u.rol === "admin" && (
          <Link href="/admin" className="btn btn-secondary w-full">Administración: dar de alta residentes</Link>
        )}
        <Link href="/transparencia" className="btn btn-ghost w-full">Ingresos y gastos del condominio</Link>
        <p className="card text-text-muted">Pronto: avisos y reservas.</p>
      </main>
    </>
  );
}
