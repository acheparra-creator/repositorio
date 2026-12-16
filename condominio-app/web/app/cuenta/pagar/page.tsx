import { usuarioActual } from "@/lib/auth";
import { hoyLocal } from "@/lib/formato";
import { Encabezado } from "@/components/Encabezado";
import { FormularioPago } from "./FormularioPago";

export default async function Pagar({ searchParams }: { searchParams: Promise<{ casa?: string }> }) {
  const u = await usuarioActual();
  const { casa } = await searchParams;
  const elegida = u.unidades.find((x) => x.numero === casa) ?? u.unidades[0];
  return (
    <>
      <Encabezado u={u} volver={`/cuenta${elegida ? `?casa=${elegida.numero}` : ""}`} />
      <main className="mx-auto max-w-[720px] space-y-4 p-5">
        <h1 className="text-[28px] font-bold">Avisar que ya pagué</h1>
        {elegida ? <FormularioPago unidades={u.unidades} elegida={elegida.id} hoy={hoyLocal()} />
          : <p className="card">Tu cuenta no tiene casa asignada.</p>}
      </main>
    </>
  );
}
