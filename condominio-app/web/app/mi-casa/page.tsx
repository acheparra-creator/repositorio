import Link from "next/link";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { comoUsuario } from "@/lib/db";
import { Encabezado } from "@/components/Encabezado";
import { FormAccion } from "@/components/FormAccion";
import { altaFamiliar, bajaFamiliar, permisoPases } from "./actions";

type Miembro = { id: string; tipo: string; puede_generar_pases: boolean; nombre: string | null; telefono: string | null; yo: boolean };
const TIPO: Record<string, string> = { titular: "Titular", familiar: "Familiar", encargado: "Encargado", inquilino: "Inquilino" };

export default async function MiCasa({ searchParams }: { searchParams: Promise<{ casa?: string }> }) {
  const u = await usuarioActual();
  if (u.unidades.length === 0) redirect("/");
  const { casa } = await searchParams;
  const unidad = u.unidades.find((x) => x.numero === casa) ?? u.unidades[0];
  const titular = unidad.tipo === "titular";
  const miembros = await comoUsuario(u.id, async (db) => (await db.query<Miembro>(
    `select m.id, m.tipo, m.puede_generar_pases, p.nombre, p.telefono, m.perfil_id = auth.uid() yo
     from membresias m left join perfiles p on p.id = m.perfil_id
     where m.unidad_id = $1 and m.activa
     order by m.tipo <> 'titular', p.nombre`, [unidad.id])).rows);
  return (
    <>
      <Encabezado u={u} volver="/" />
      <main className="mx-auto max-w-[720px] space-y-5 p-5">
        <h1 className="text-[28px] font-bold">Mi casa {unidad.numero}</h1>
        {u.unidades.length > 1 && (
          <nav className="flex gap-2" aria-label="Elegir casa">
            {u.unidades.map((x) => (
              <Link key={x.id} href={`/mi-casa?casa=${x.numero}`} aria-current={x.id === unidad.id ? "page" : undefined}
                className={`btn px-4 ${x.id === unidad.id ? "btn-primary" : "btn-secondary"}`}>Casa {x.numero}</Link>
            ))}
          </nav>
        )}
        <p className="text-text-muted">
          {titular ? "Da de alta a quien vive o trabaja en tu casa. Cada quien entra con su propio correo, y tú decides quién puede crear pases."
            : "Solo el titular de la casa puede agregar o quitar personas."}
        </p>
        <ul className="space-y-3" data-testid="miembros">
          {miembros.map((m) => (
            <li key={m.id} className="card space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[20px] font-bold">{m.nombre ?? "—"}{m.yo && " (tú)"}</p>
                  {m.telefono && <p className="text-text-muted">{m.telefono}</p>}
                </div>
                <span className="badge bg-accent-soft text-accent">{TIPO[m.tipo] ?? m.tipo}</span>
              </div>
              <p className={m.puede_generar_pases ? "text-success" : "text-text-muted"}>
                {m.puede_generar_pases ? "✓ Puede crear pases" : "No puede crear pases"}
              </p>
              {titular && m.tipo !== "titular" && (
                <div className="grid grid-cols-2 items-start gap-2">
                  <FormAccion accion={permisoPases} boton={m.puede_generar_pases ? "Quitar pases" : "Permitir pases"} variante="secondary" className="space-y-2">
                    <input type="hidden" name="membresia" value={m.id} />
                    <input type="hidden" name="valor" value={m.puede_generar_pases ? "no" : "si"} />
                  </FormAccion>
                  <FormAccion accion={bajaFamiliar} boton="Dar de baja" variante="danger" className="space-y-2"
                    confirmar={`¿Dar de baja a ${m.nombre ?? "esta persona"}? Ya no podrá entrar a la app por esta casa.`}>
                    <input type="hidden" name="membresia" value={m.id} />
                  </FormAccion>
                </div>
              )}
            </li>
          ))}
        </ul>
        {titular && (
          <section className="card">
            <h2 className="text-[20px] font-bold">Agregar a alguien</h2>
            <FormAccion accion={altaFamiliar} boton="Dar de alta" className="mt-4 space-y-4" testid="alta-familiar" limpiar>
              <input type="hidden" name="unidad" value={unidad.id} />
              <div>
                <label htmlFor="nombre" className="field-label">Nombre completo</label>
                <input id="nombre" name="nombre" required minLength={3} maxLength={120} className="field-input" />
              </div>
              <div>
                <label htmlFor="email" className="field-label">Correo (con él entra a la app)</label>
                <input id="email" name="email" type="email" autoComplete="off" className="field-input" />
              </div>
              <div>
                <label htmlFor="telefono" className="field-label">Teléfono (opcional)</label>
                <input id="telefono" name="telefono" type="tel" maxLength={30} className="field-input" />
              </div>
              <div>
                <label htmlFor="tipo" className="field-label">¿Quién es?</label>
                <select id="tipo" name="tipo" defaultValue="familiar" className="field-input">
                  <option value="familiar">Familiar que vive aquí</option>
                  <option value="encargado">Encargado o empleado de la casa</option>
                  <option value="inquilino">Inquilino</option>
                </select>
              </div>
            </FormAccion>
          </section>
        )}
      </main>
    </>
  );
}
