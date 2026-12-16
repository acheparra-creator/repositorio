"use server";
import { revalidatePath } from "next/cache";
import { exigirRol } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";
import { CORREO_EXISTE, borrarCuenta, crearCuenta } from "@/lib/cuentas";
import { revisarPadron, type Base } from "@/lib/padron";

export type ResultadoPadron = {
  ok: boolean; aplicado: boolean; mensaje: string;
  porCargar: { nombre: string; casas: string; rol: string; correo: string | null }[];
  errores: string[]; avisos: string[];
} | null;

export async function importarPadron(_: ResultadoPadron, f: FormData): Promise<ResultadoPadron> {
  const admin = await exigirRol("admin");
  const texto = String(f.get("texto") ?? "");
  const aplicar = f.get("aplicar") === "si";
  const vacio = { porCargar: [], errores: [], avisos: [] };
  if (texto.length > 500_000) return { ok: false, aplicado: false, mensaje: "El archivo es demasiado grande para un padrón.", ...vacio };

  const base: Base = await comoUsuario(admin.id, async (db) => ({
    unidades: (await db.query<{ numero: string }>("select numero from unidades")).rows.map((r) => r.numero),
    titulares: Object.fromEntries((await db.query<{ numero: string; nombre: string }>(
      `select u.numero, p.nombre from membresias m join unidades u on u.id = m.unidad_id join perfiles p on p.id = m.perfil_id
       where m.tipo = 'titular' and m.activa`)).rows.map((r) => [r.numero, r.nombre])),
    miembros: (await db.query<{ casa: string; nombre: string }>(
      `select u.numero casa, p.nombre from membresias m join unidades u on u.id = m.unidad_id join perfiles p on p.id = m.perfil_id
       where m.activa`)).rows,
    staff: (await db.query<{ rol: string; nombre: string }>("select rol, nombre from perfiles where rol <> 'residente'")).rows,
  }));
  const exigirCorreo = !!process.env.SUPABASE_URL;
  const r = revisarPadron(texto, base, exigirCorreo);
  const porCargar = r.personas.map((p) => ({
    nombre: p.nombre, rol: p.rol, correo: p.correo,
    casas: p.casas.map((c) => `${c.casa} (${c.tipo})`).join(", "),
  }));
  const avisos = [
    ...(r.yaCargadas.length ? [`${r.yaCargadas.length} persona(s) ya estaban dadas de alta: se saltan.`] : []),
    ...(r.sinTitular.length ? [`${r.sinTitular.length} casa(s) quedarían sin titular: ${r.sinTitular.join(", ")}.`] : []),
  ];
  if (r.errores.length) return { ok: false, aplicado: false, mensaje: `El archivo tiene ${r.errores.length} problema(s). Corrígelo y vuelve a subirlo.`, porCargar, errores: r.errores, avisos };
  if (!aplicar) return { ok: true, aplicado: false, mensaje: `${r.filas} filas revisadas: ${porCargar.length} persona(s) por dar de alta.`, porCargar, errores: [], avisos };

  let creadas = 0;
  const fallas: string[] = [];
  for (const p of r.personas) {
    let id: string | null = null;
    try {
      id = await crearCuenta(p.correo);
      const nuevo = id;
      await comoUsuario(admin.id, async (db) => {
        await db.query("insert into perfiles (id, nombre, telefono, rol) values ($1, $2, $3, $4)", [nuevo, p.nombre, p.telefono, p.rol]);
        for (const c of p.casas) {
          await db.query("insert into membresias (unidad_id, perfil_id, tipo) select id, $2, $3 from unidades where numero = $1", [c.casa, nuevo, c.tipo]);
        }
      });
      creadas++;
    } catch (e) {
      if (id) await borrarCuenta(id);
      const m = mensajeError(e);
      fallas.push(m === CORREO_EXISTE ? `${p.nombre} (${p.correo}): ese correo ya tiene cuenta; agrégalo a su casa a mano.` : `${p.nombre}: ${m}`);
    }
  }
  revalidatePath("/admin");
  return {
    ok: fallas.length === 0, aplicado: true,
    mensaje: `${creadas} persona(s) dadas de alta.${fallas.length ? ` ${fallas.length} no se pudieron.` : " Ya pueden entrar con su correo."}`,
    porCargar: [], errores: fallas, avisos: [],
  };
}
