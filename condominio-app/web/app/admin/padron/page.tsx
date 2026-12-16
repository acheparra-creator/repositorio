import { exigirRol } from "@/lib/auth";
import { Encabezado } from "@/components/Encabezado";
import { Importar } from "./Importar";

export default async function Padron() {
  const u = await exigirRol("admin");
  return (
    <>
      <Encabezado u={u} volver="/admin" />
      <main className="mx-auto max-w-[720px] space-y-4 p-5">
        <h1 className="text-[28px] font-bold">Cargar el padrón</h1>
        <div className="card space-y-2">
          <p>En Excel deja una fila de títulos con estas columnas (el orden no importa):</p>
          <p className="font-bold">casa · nombre · correo · telefono · tipo · rol</p>
          <ul className="list-disc space-y-1 pl-6 text-text-muted">
            <li><b>tipo</b>: titular, familiar, encargado o inquilino. Vacío = titular.</li>
            <li><b>rol</b>: vacío para residentes; comite, admin o guardia para el personal (sin casa).</li>
            <li>Quien tiene dos casas va en dos filas con el mismo correo.</li>
          </ul>
          <p>Luego <b>Archivo → Guardar como → CSV UTF-8</b> y súbelo aquí. Primero verás la revisión; nada se guarda hasta que confirmes.</p>
        </div>
        <Importar />
      </main>
    </>
  );
}
