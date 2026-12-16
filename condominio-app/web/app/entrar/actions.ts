"use server";
import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { cerrarSesion, iniciarSesion, loginDeDesarrollo } from "@/lib/auth";
import { entradaPorCorreo, enviarCodigo, verificarCodigo, normalizarCorreo } from "@/lib/entrada";

async function entrarConId(id: string) {
  const r = await pool.query<{ rol: string }>("select rol from perfiles where id = $1 and activo", [id]);
  if (!r.rowCount) return false;
  await iniciarSesion(id);
  redirect(r.rows[0].rol === "guardia" ? "/caseta" : "/");
}

// Entrada de prueba: solo existe con DEV_LOGIN=1 (desarrollo local).
export async function entrarComo(formData: FormData) {
  if (!loginDeDesarrollo()) throw new Error("No disponible");
  if (!(await entrarConId(String(formData.get("id") ?? "")))) throw new Error("Usuario no encontrado");
}

export type EstadoEntrada = { paso: "correo" | "codigo"; email: string; mensaje: string; error: boolean };

// Un solo formulario en dos pasos: correo → código.
export async function entrarConCorreo(prev: EstadoEntrada, f: FormData): Promise<EstadoEntrada> {
  if (!entradaPorCorreo()) return { ...prev, mensaje: "La entrada por correo no está configurada.", error: true };
  const accion = String(f.get("accion") ?? "");
  if (accion === "otro") return { paso: "correo", email: "", mensaje: "", error: false };
  const email = normalizarCorreo(String(f.get("email") ?? ""));

  if (accion === "enviar") {
    const r = await enviarCodigo(email);
    return r.ok
      ? { paso: "codigo", email, mensaje: r.mensaje, error: false }
      : { paso: prev.paso, email, mensaje: r.mensaje, error: true };
  }

  const r = await verificarCodigo(email, String(f.get("codigo") ?? ""));
  if ("id" in r) {
    if (await entrarConId(r.id)) return prev; // entrarConId redirige
    return { paso: "correo", email, mensaje: "Tu cuenta no está activa. Habla con la administración.", error: true };
  }
  return { paso: "codigo", email, mensaje: r.mensaje, error: true };
}

export async function salir() {
  await cerrarSesion();
  redirect("/entrar");
}
