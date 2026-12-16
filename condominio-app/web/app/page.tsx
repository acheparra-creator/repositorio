import Link from "next/link";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { Encabezado } from "@/components/Encabezado";
import { BotonPanico } from "@/components/BotonPanico";
import { AlertasVecinos } from "@/components/AlertasVecinos";
import { ActivarAvisos } from "@/components/ActivarAvisos";

export default async function Inicio() {
  const u = await usuarioActual();
  if (u.rol === "guardia") redirect("/caseta");
  const casa = u.unidades.map((x) => x.numero).join(" y ");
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
          </>
        )}
        {u.rol === "admin" && (
          <Link href="/admin" className="btn btn-secondary w-full">Administración: dar de alta residentes</Link>
        )}
        <p className="card text-text-muted">Pronto: pagos, avisos y reservas.</p>
      </main>
    </>
  );
}
