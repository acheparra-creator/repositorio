import { exigirRol } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { Encabezado } from "@/components/Encabezado";
import { FormularioAlta } from "./FormularioAlta";

export default async function Admin() {
  const u = await exigirRol("admin");
  const { unidades, personas } = await comoUsuario(u.id, async (db) => ({
    unidades: (await db.query("select id, numero from unidades order by numero::int")).rows,
    personas: (await db.query(
      `select p.id, p.nombre, p.rol, string_agg(un.numero || ' (' || m.tipo || ')', ', ' order by un.numero::int) casas
       from perfiles p left join membresias m on m.perfil_id = p.id and m.activa
       left join unidades un on un.id = m.unidad_id
       group by p.id order by p.nombre`)).rows,
  }));
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Dar de alta</h1>
        <FormularioAlta unidades={unidades} />
        <section>
          <h2 className="mb-2 text-[22px] font-bold">Personas ({personas.length})</h2>
          <ul className="card divide-y divide-border p-0">
            {personas.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 px-5 py-3">
                <span>{p.nombre}</span>
                <span className="text-right text-[15px] text-text-muted">{p.casas ?? p.rol}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
