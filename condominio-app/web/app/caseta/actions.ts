"use server";
import { revalidatePath } from "next/cache";
import { exigirRol } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";

export type Veredicto = {
  permitido: boolean; motivo: string; nombre: string | null; unidad: string | null; tipo: string | null;
};

export async function validarPase(token: string, sentido: "entrada" | "salida" = "entrada"): Promise<Veredicto> {
  const u = await exigirRol("guardia");
  const limpio = String(token).trim().slice(0, 200);
  try {
    const r = await comoUsuario(u.id, (db) =>
      db.query("select permitido, motivo, nombre, unidad, tipo from validar_pase($1, $2)", [limpio, sentido]),
    );
    revalidatePath("/caseta");
    return r.rows[0];
  } catch (e) {
    return { permitido: false, motivo: mensajeError(e), nombre: null, unidad: null, tipo: null };
  }
}
