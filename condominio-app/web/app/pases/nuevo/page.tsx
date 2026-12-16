import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { Encabezado } from "@/components/Encabezado";
import { hoyLocal } from "@/lib/formato";
import { Formulario } from "./Formulario";

export default async function NuevoPase() {
  const u = await usuarioActual();
  if (!u.unidades.length) redirect("/");
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-4 p-5">
        <h1 className="text-[28px] font-bold">Pase de visita</h1>
        <p className="text-text-muted">Un solo uso, máximo un día. La caseta escanea el QR en la entrada.</p>
        <Formulario unidades={u.unidades} hoy={hoyLocal()} />
      </main>
    </>
  );
}
