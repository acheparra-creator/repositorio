"use server";
import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { cerrarSesion, iniciarSesion, loginDeDesarrollo } from "@/lib/auth";

// Entrada de prueba: solo existe con DEV_LOGIN=1 (desarrollo local).
export async function entrarComo(formData: FormData) {
  if (!loginDeDesarrollo()) throw new Error("No disponible");
  const id = String(formData.get("id") ?? "");
  const r = await pool.query<{ rol: string }>("select rol from perfiles where id = $1 and activo", [id]);
  if (!r.rowCount) throw new Error("Usuario no encontrado");
  await iniciarSesion(id);
  redirect(r.rows[0].rol === "guardia" ? "/caseta" : "/");
}

export async function salir() {
  await cerrarSesion();
  redirect("/entrar");
}
