import Link from "next/link";
import { exigirRol } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { Encabezado } from "@/components/Encabezado";
import { FormularioAlta } from "./FormularioAlta";
import { FormAccion } from "@/components/FormAccion";
import { cambiarActivo } from "./actions";

export default async function Admin() {
  const u = await exigirRol("admin");
  const { unidades, personas } = await comoUsuario(u.id, async (db) => ({
    unidades: (await db.query("select id, numero from unidades order by numero::int")).rows,
    personas: (await db.query(
      `select p.id, p.nombre, p.rol, p.activo, string_agg(un.numero || ' (' || m.tipo || ')', ', ' order by un.numero::int) casas
       from perfiles p left join membresias m on m.perfil_id = p.id and m.activa
       left join unidades un on un.id = m.unidad_id
       group by p.id order by p.activo desc, p.nombre`)).rows,
  }));
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Dar de alta</h1>
        <Link href="/admin/padron" className="btn btn-secondary w-full" data-testid="ir-padron">Cargar el padrón completo desde Excel</Link>
        <FormularioAlta unidades={unidades} />
        <section>
          <h2 className="mb-2 text-[22px] font-bold">Personas ({personas.length})</h2>
          <ul className="card divide-y divide-border p-0">
            {personas.map((p) => (
              <li key={p.id} className="space-y-2 px-5 py-3" data-testid="persona">
                <div className="flex justify-between gap-3">
                  <span className={p.activo ? "" : "text-text-muted line-through"}>{p.nombre}</span>
                  <span className="text-right text-[15px] text-text-muted">{p.activo ? (p.casas ?? p.rol) : "Inactivo"}</span>
                </div>
                {p.id !== u.id && (
                  <FormAccion accion={cambiarActivo} boton={p.activo ? "Dar de baja" : "Reactivar"} variante="secondary" className="space-y-2"
                    confirmar={p.activo ? `¿Dar de baja a ${p.nombre}? Ya no podrá entrar a la app.` : undefined}>
                    <input type="hidden" name="perfil" value={p.id} />
                    <input type="hidden" name="activar" value={p.activo ? "no" : "si"} />
                  </FormAccion>
                )}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
