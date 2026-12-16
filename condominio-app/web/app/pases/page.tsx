import Link from "next/link";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { fechaHora } from "@/lib/formato";
import { Encabezado } from "@/components/Encabezado";
import { BotonRevocar } from "./BotonRevocar";
import { BotonNuevoQr } from "./BotonNuevoQr";

type Pase = {
  id: string; nombre_visitante: string; numero: string; tipo: string;
  valido_desde: Date; valido_hasta: Date; usos: number; usos_max: number | null; revocado_el: Date | null;
};

function estado(p: Pase) {
  if (p.revocado_el) return { txt: "— Revocado", cls: "bg-surface text-text-muted", vivo: false };
  if (p.usos_max !== null && p.usos >= p.usos_max) return { txt: "✓ Usado", cls: "bg-success-soft text-success", vivo: false };
  if (new Date(p.valido_hasta) < new Date()) return { txt: "— Vencido", cls: "bg-surface text-text-muted", vivo: false };
  return { txt: "● Vigente", cls: "bg-accent-soft text-accent", vivo: true };
}

export default async function MisPases() {
  const u = await usuarioActual();
  const pases = await comoUsuario(u.id, async (db) =>
    (await db.query<Pase>(
      `select p.id, p.nombre_visitante, un.numero, p.tipo, p.valido_desde, p.valido_hasta,
              p.usos, p.usos_max, p.revocado_el
       from pases p join unidades un on un.id = p.unidad_id
       order by p.valido_hasta desc limit 50`,
    )).rows,
  );
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[28px] font-bold">Mis pases</h1>
          <Link href="/pases/nuevo" className="btn btn-primary">Nuevo</Link>
        </div>
        {pases.length === 0 && (
          <p className="card text-text-muted">Aún no tienes pases. Crea uno para tu próxima visita.</p>
        )}
        <ul className="space-y-3">
          {pases.map((p) => {
            const e = estado(p);
            return (
              <li key={p.id} className="card space-y-2" data-testid="pase">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold">{p.nombre_visitante}</p>
                    <p className="text-[15px] text-text-muted">Casa {p.numero} · {fechaHora(p.valido_desde)} a {fechaHora(p.valido_hasta)}</p>
                  </div>
                  <span className={`badge shrink-0 ${e.cls}`}>{e.txt}</span>
                </div>
                {e.vivo && (
                  <div className="flex flex-wrap gap-2">
                    <BotonNuevoQr id={p.id} />
                    <BotonRevocar id={p.id} nombre={p.nombre_visitante} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
