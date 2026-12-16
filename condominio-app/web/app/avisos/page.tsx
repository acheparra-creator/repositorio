import Link from "next/link";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { fechaHora } from "@/lib/formato";
import { Encabezado } from "@/components/Encabezado";
import { FormAccion } from "@/components/FormAccion";
import { publicarAviso } from "./actions";

type Aviso = { id: string; titulo: string; cuerpo: string; importante: boolean; publicado_el: Date; leido: boolean };

export default async function Avisos() {
  const u = await usuarioActual();
  const staff = u.rol === "admin" || u.rol === "comite";
  const avisos = await comoUsuario(u.id, async (db) => (await db.query<Aviso>(
    `select a.id, a.titulo, a.cuerpo, a.importante, a.publicado_el,
            exists (select 1 from lecturas_aviso l where l.aviso_id = a.id and l.perfil_id = auth.uid()) leido
     from avisos a order by a.publicado_el desc limit 50`)).rows);
  return (
    <>
      <Encabezado u={u} volver={u.rol === "guardia" ? "/caseta" : "/"} />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Avisos</h1>
        {staff && (
          <details className="card">
            <summary className="cursor-pointer text-[20px] font-bold">Publicar un aviso</summary>
            <FormAccion accion={publicarAviso} boton="Publicar" className="mt-4 space-y-4" testid="publicar">
              <div>
                <label htmlFor="titulo" className="field-label">Título</label>
                <input id="titulo" name="titulo" required maxLength={120} className="field-input" />
              </div>
              <div>
                <label htmlFor="cuerpo" className="field-label">Aviso</label>
                <textarea id="cuerpo" name="cuerpo" required rows={5} maxLength={4000} className="field-input min-h-32 py-3" />
              </div>
              <label className="flex min-h-12 items-center gap-3">
                <input type="checkbox" name="importante" className="size-6" /> Importante (se marca en rojo y llega al celular de quien activó avisos)
              </label>
            </FormAccion>
          </details>
        )}
        {avisos.length === 0 ? <p className="card text-text-muted">Aún no hay avisos.</p> : (
          <ul className="space-y-3" data-testid="avisos">
            {avisos.map((a) => (
              <li key={a.id}>
                <Link href={`/avisos/${a.id}`} className={`card block ${a.importante ? "border-danger" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <p className={`text-[20px] ${a.leido ? "font-semibold" : "font-bold"}`}>
                      {!a.leido && <span className="mr-2 inline-block size-3 rounded-full bg-accent" aria-label="sin leer" />}
                      {a.titulo}
                    </p>
                    {a.importante && <span className="badge bg-danger-soft text-danger">Importante</span>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-text-muted">{a.cuerpo}</p>
                  <p className="mt-1 text-[15px] text-text-muted">{fechaHora(a.publicado_el)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
