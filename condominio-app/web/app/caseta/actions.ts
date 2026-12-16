"use server";
import { revalidatePath } from "next/cache";
import { exigirRol } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";

export type Veredicto = {
  permitido: boolean; motivo: string; nombre: string | null; unidad: string | null; tipo: string | null;
  pase_id: string | null; tiene_foto: boolean;
};

export type ResultadoManual = { ok: boolean; mensaje: string } | null;

export async function registrarManual(_: ResultadoManual, f: FormData): Promise<ResultadoManual> {
  const u = await exigirRol("guardia");
  const nombre = String(f.get("nombre") ?? "").trim().slice(0, 120);
  const unidad = String(f.get("unidad") ?? "") || null;
  const placa = String(f.get("placa") ?? "").trim().toUpperCase().slice(0, 15) || null;
  if (nombre.length < 2) return { ok: false, mensaje: "Escribe el nombre o la empresa." };
  try {
    await comoUsuario(u.id, (db) => db.query(
      `insert into accesos (unidad_id, guardia_id, sentido, metodo, nombre, placa, resultado)
       values ($1, auth.uid(), 'entrada', 'manual', $2, $3, 'permitido')`, [unidad, nombre, placa]));
    revalidatePath("/caseta");
    return { ok: true, mensaje: `Entrada de ${nombre} registrada.` };
  } catch (e) {
    return { ok: false, mensaje: mensajeError(e) };
  }
}

export async function validarPase(token: string, sentido: "entrada" | "salida" = "entrada"): Promise<Veredicto> {
  const u = await exigirRol("guardia");
  const limpio = String(token).trim().slice(0, 200);
  try {
    const r = await comoUsuario(u.id, (db) =>
      db.query("select permitido, motivo, nombre, unidad, tipo, pase_id, tiene_foto from validar_pase($1, $2)", [limpio, sentido]),
    );
    revalidatePath("/caseta");
    return r.rows[0];
  } catch (e) {
    return { permitido: false, motivo: mensajeError(e), nombre: null, unidad: null, tipo: null, pase_id: null, tiene_foto: false };
  }
}
