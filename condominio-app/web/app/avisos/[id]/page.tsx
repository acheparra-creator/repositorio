import { notFound } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { fechaHora } from "@/lib/formato";
import { Encabezado } from "@/components/Encabezado";
import { FormAccion } from "@/components/FormAccion";
import { borrarAviso } from "../actions";

export default async function Aviso({ params }: { params: Promise<{ id: string }> }) {
  const u = await usuarioActual();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = u.rol === "admin" || u.rol === "comite";
  const d = await comoUsuario(u.id, async (db) => {
    const a = (await db.query<{ titulo: string; cuerpo: string; importante: boolean; publicado_el: Date }>(
      "select titulo, cuerpo, importante, publicado_el from avisos where id = $1", [id])).rows[0];
    if (!a) return null;
    // Abrirlo cuenta como leído.
    await db.query("insert into lecturas_aviso (aviso_id, perfil_id) values ($1, auth.uid()) on conflict do nothing", [id]);
    if (!staff) return { a, sinLeer: null, total: 0 };
    const sinLeer = (await db.query<{ numero: string }>("select numero from casas_sin_leer($1)", [id])).rows.map((r) => r.numero);
    const total = (await db.query<{ n: number }>(
      `select count(distinct m.unidad_id)::int n from membresias m join perfiles p on p.id = m.perfil_id where m.activa and p.activo`)).rows[0].n;
    return { a, sinLeer, total };
  });
  if (!d) notFound();
  return (
    <>
      <Encabezado u={u} volver="/avisos" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <article className={`card space-y-3 ${d.a.importante ? "border-danger" : ""}`}>
          {d.a.importante && <span className="badge bg-danger-soft text-danger">Importante</span>}
          <h1 className="text-[28px] font-bold">{d.a.titulo}</h1>
          <p className="text-[15px] text-text-muted">{fechaHora(d.a.publicado_el)}</p>
          <p className="whitespace-pre-wrap text-[18px] leading-relaxed">{d.a.cuerpo}</p>
        </article>
        {d.sinLeer && (
          <section className="card space-y-2" data-testid="lecturas">
            <h2 className="text-[22px] font-bold">Leído en {d.total - d.sinLeer.length} de {d.total} casas</h2>
            {d.sinLeer.length > 0 && <p className="text-text-muted">Sin leer: casas {d.sinLeer.join(", ")}</p>}
            <FormAccion accion={borrarAviso} boton="Borrar aviso" variante="secondary" confirmar="¿Borrar este aviso para todos?">
              <input type="hidden" name="aviso" value={id} />
            </FormAccion>
          </section>
        )}
      </main>
    </>
  );
}
