import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { Encabezado } from "@/components/Encabezado";
import { hoyLocal } from "@/lib/formato";
import { Formulario } from "./Formulario";

function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export default async function PaseTrabajador() {
  const u = await usuarioActual();
  if (!u.unidades.length) redirect("/");
  const hoy = hoyLocal();
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-4 p-5">
        <h1 className="text-[28px] font-bold">Pase de trabajador</h1>
        <p className="text-text-muted">Para quien viene seguido: limpieza, jardín, obra. Solo entra los días y horas que elijas.</p>
        <Formulario unidades={u.unidades} hoy={hoy} venceDefecto={sumarDias(hoy, 90)} venceMax={sumarDias(hoy, 365)} />
      </main>
    </>
  );
}
