import Link from "next/link";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { Encabezado } from "@/components/Encabezado";

export default async function Inicio() {
  const u = await usuarioActual();
  if (u.rol === "guardia") redirect("/caseta");
  return (
    <>
      <Encabezado u={u} />
      <main className="mx-auto max-w-[720px] space-y-4 p-5">
        <h1 className="text-[28px] font-bold">Hola</h1>
        {u.unidades.length > 0 && (
          <div className="space-y-3">
            <Link href="/pases/nuevo" className="btn btn-primary btn-lg w-full">Crear pase de visita</Link>
            <Link href="/pases" className="btn btn-secondary w-full">Mis pases</Link>
          </div>
        )}
        {u.rol === "admin" && (
          <Link href="/admin" className="btn btn-secondary w-full">Administración: dar de alta residentes</Link>
        )}
        <p className="card text-text-muted">
          Pronto: botón de pánico, pases para trabajadores, pagos y avisos.
        </p>
      </main>
    </>
  );
}
