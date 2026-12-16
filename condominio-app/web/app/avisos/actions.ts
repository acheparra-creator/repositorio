"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { exigirRol } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";
import { avisarATodos } from "@/lib/push";

export type Resultado = { ok: boolean; mensaje: string } | null;

export async function publicarAviso(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await exigirRol("admin", "comite");
  const titulo = String(f.get("titulo") ?? "").trim().slice(0, 120);
  const cuerpo = String(f.get("cuerpo") ?? "").trim().slice(0, 4000);
  const importante = f.get("importante") === "on";
  if (titulo.length < 3) return { ok: false, mensaje: "Escribe un título." };
  if (cuerpo.length < 3) return { ok: false, mensaje: "Escribe el aviso." };
  let id: string;
  try {
    id = await comoUsuario(u.id, async (db) => (await db.query<{ id: string }>(
      "insert into avisos (titulo, cuerpo, importante, publicado_por) values ($1, $2, $3, $4) returning id",
      [titulo, cuerpo, importante, u.id])).rows[0].id);
  } catch (e) {
    return { ok: false, mensaje: mensajeError(e) };
  }
  // A todos los que activaron avisos; el importante con el mismo canal que el resto (no insistente).
  after(() => avisarATodos(u.id, {
    titulo: importante ? `Importante: ${titulo}` : titulo,
    cuerpo: cuerpo.length > 140 ? cuerpo.slice(0, 137) + "…" : cuerpo,
    url: `/avisos/${id}`,
    tipo: "aviso",
  }));
  revalidatePath("/avisos");
  redirect(`/avisos/${id}`);
}

export async function borrarAviso(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await exigirRol("admin", "comite");
  const id = String(f.get("aviso") ?? "");
  try {
    await comoUsuario(u.id, (db) => db.query("delete from avisos where id = $1", [id]));
  } catch (e) {
    return { ok: false, mensaje: mensajeError(e) };
  }
  revalidatePath("/avisos");
  redirect("/avisos");
}
