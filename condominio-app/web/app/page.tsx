import Link from "next/link";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { Encabezado } from "@/components/Encabezado";
import { BotonPanico } from "@/components/BotonPanico";
import { AlertasVecinos } from "@/components/AlertasVecinos";
import { Icono, type NombreIcono } from "@/components/Icono";
import { CerrarSesion } from "@/components/CerrarSesion";
import { ActivarAvisos } from "@/components/ActivarAvisos";
import { comoUsuario } from "@/lib/db";
import { pesos } from "@/lib/dinero";

function Tarjeta({ href, icono, titulo, detalle, marca, testid }:
  { href: string; icono: NombreIcono; titulo: string; detalle?: string; marca?: string | null; testid?: string }) {
  return (
    <Link href={href} data-testid={testid} className="relative flex min-h-[104px] flex-col justify-between gap-2 rounded-[20px] border border-border bg-bg p-4">
      <span className="flex items-start justify-between text-accent">
        <Icono n={icono} />
        {marca && <span className="badge bg-warning-soft text-warning">{marca}</span>}
      </span>
      <span>
        <span className="block font-bold leading-tight">{titulo}</span>
        {detalle && <span className="block text-[15px] leading-snug text-text-muted">{detalle}</span>}
      </span>
    </Link>
  );
}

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
  const conCasa = u.unidades.length > 0;
  const staff = u.rol === "admin" || u.rol === "comite";
  return (
    <>
      <Encabezado u={u} />
      <main className={`mx-auto max-w-[720px] space-y-6 p-5 ${conCasa ? "pb-32" : ""}`}>
        <AlertasVecinos />
        {urgente && (
          <Link href={`/avisos/${urgente.id}`} className="card block border-danger bg-danger-soft" data-testid="aviso-importante">
            <span className="badge bg-danger text-on-danger">Aviso importante</span>
            <p className="mt-2 text-[20px] font-bold text-danger">{urgente.titulo}</p>
          </Link>
        )}
        {conCasa && (
          <section aria-label="Visitas y trabajadores" className="space-y-3">
            <Link href="/pases/nuevo" className="flex items-center gap-4 rounded-[20px] bg-accent p-5 text-on-accent">
              <Icono n="qr" className="size-11 shrink-0" />
              <span>
                <span className="block text-[22px] font-bold leading-tight">Crear pase de visita</span>
                <span className="block text-[16px]">Manda el QR por WhatsApp</span>
              </span>
            </Link>
            <div className="grid grid-cols-2 gap-3">
              <Tarjeta href="/pases/trabajador" icono="trabajador" titulo="Pase de trabajador" detalle="Con foto y horario" />
              <Tarjeta href="/pases" icono="pases" titulo="Mis pases" detalle="Ver o cancelar" />
            </div>
          </section>
        )}
        <section className="space-y-3">
          <h2 className="text-[20px] font-bold">{conCasa ? "Mi casa" : "Condominio"}</h2>
          <div className="grid grid-cols-2 gap-3">
            <Tarjeta href="/avisos" icono="aviso" titulo="Avisos" testid="ir-avisos" marca={d.sinLeer.length ? `${d.sinLeer.length}` : null} />
            <Tarjeta href="/reportes" icono="reporte" titulo="Reportes" testid="ir-reportes"
              marca={staff && d.reportes > 0 ? `${d.reportes} pendientes` : null} />
            {conCasa && (
              <>
                <Tarjeta href="/mi-casa" icono="casa" titulo="Mi familia" detalle="Quién vive aquí" testid="ir-mi-casa" />
                <Tarjeta href="/cuenta" icono="cuenta" titulo="Estado de cuenta" testid="resumen-cuenta"
                  detalle={saldo > 0 ? `Debes ${pesos(saldo)}` : saldo < 0 ? `A favor ${pesos(-saldo)}` : "Al corriente"} />
              </>
            )}
          </div>
        </section>
        {staff && (
          <section className="space-y-3" data-testid="solo-administracion">
            <div>
              <h2 className="text-[20px] font-bold">Administración</h2>
              <p className="text-[15px] text-text-muted">Los vecinos no ven esta sección.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {u.rol === "admin" && <Tarjeta href="/admin" icono="personas" titulo="Residentes" detalle="Dar de alta y de baja" />}
              <Tarjeta href="/finanzas" icono="finanzas" titulo="Finanzas" detalle="Cuotas, pagos y gastos" />
            </div>
          </section>
        )}
        {conCasa && <ActivarAvisos llavePublica={process.env.VAPID_PUBLIC_KEY ?? null} />}
        <p className="flex flex-wrap justify-center gap-x-6 gap-y-1 text-[15px]">
          <Link href="/transparencia" className="py-2 text-accent underline">Ingresos y gastos del condominio</Link>
          <Link href="/privacidad" className="py-2 text-text-muted underline">Aviso de privacidad</Link>
        </p>
        <CerrarSesion />
      </main>
      {conCasa && <BotonPanico casa={casa} />}
    </>
  );
}
