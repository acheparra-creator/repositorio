import { usuarioActual } from "@/lib/auth";
import { Encabezado } from "@/components/Encabezado";
import { FormularioReporte } from "./FormularioReporte";

export default async function NuevoReporte() {
  const u = await usuarioActual();
  return (
    <>
      <Encabezado u={u} volver="/reportes" />
      <main className="mx-auto max-w-[720px] space-y-4 p-5">
        <h1 className="text-[28px] font-bold">Reportar algo</h1>
        <p className="text-text-muted">Llega a la administración. Para una emergencia usa el botón de pánico o llama a la caseta.</p>
        <FormularioReporte unidades={u.unidades.map(({ id, numero }) => ({ id, numero }))} />
      </main>
    </>
  );
}
