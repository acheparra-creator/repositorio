"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { usuarioActual, exigirRol } from "@/lib/auth";
import { comoUsuario, mensajeError } from "@/lib/db";
import { tipoArchivo } from "@/lib/archivo";
import { avisarA, avisarAStaff } from "@/lib/push";
import { CATEGORIAS_REPORTE, ESTADOS_REPORTE, MAX_FOTO, MAX_FOTOS, frase, nombreCategoria, type EstadoReporte } from "@/lib/reportes";

export type Resultado = { ok: boolean; mensaje: string } | null;

const UUID = /^[0-9a-f-]{36}$/;
const corto = (t: string) => (t.length > 120 ? t.slice(0, 117) + "…" : t);

export async function crearReporte(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await usuarioActual();
  const categoria = String(f.get("categoria") ?? "");
  const descripcion = String(f.get("descripcion") ?? "").trim().slice(0, 2000);
  const donde = String(f.get("donde") ?? "");
  const lugar = String(f.get("lugar") ?? "").trim().slice(0, 80) || null;
  if (!CATEGORIAS_REPORTE.some((c) => c.valor === categoria)) return { ok: false, mensaje: "Elige de qué se trata." };
  if (descripcion.length < 5) return { ok: false, mensaje: "Describe qué pasa." };
  // "comun" o el id de una casa propia; la base vuelve a revisar que sea suya.
  const unidad = donde === "comun" ? null : u.unidades.find((x) => x.id === donde)?.id;
  if (unidad === undefined) return { ok: false, mensaje: "Elige dónde es." };
  if (!unidad && !lugar) return { ok: false, mensaje: "Escribe en qué parte del condominio es." };

  const archivos = f.getAll("foto").filter((v): v is File => typeof v !== "string" && v.size > 0);
  if (archivos.length > MAX_FOTOS) return { ok: false, mensaje: `Máximo ${MAX_FOTOS} fotos.` };
  const fotos: { datos: Buffer; tipo: string }[] = [];
  for (const a of archivos) {
    if (a.size > MAX_FOTO) return { ok: false, mensaje: "Una foto pesa demasiado. Intenta con otra." };
    const datos = Buffer.from(await a.arrayBuffer());
    const tipo = tipoArchivo(datos, false);
    if (!tipo) return { ok: false, mensaje: "Solo se aceptan fotos (JPG o PNG)." };
    fotos.push({ datos, tipo });
  }

  let id: string;
  try {
    id = await comoUsuario(u.id, async (db) => {
      const t = (await db.query<{ id: string }>(
        `insert into tickets (unidad_id, abierto_por, categoria, descripcion, lugar)
         values ($1, auth.uid(), $2, $3, $4) returning id`, [unidad, categoria, descripcion, lugar])).rows[0].id;
      for (const x of fotos) {
        await db.query("insert into ticket_fotos (ticket_id, subida_por, datos, tipo) values ($1, auth.uid(), $2, $3)", [t, x.datos, x.tipo]);
      }
      return t;
    });
  } catch (e) {
    return { ok: false, mensaje: frase(mensajeError(e)) };
  }
  const casa = unidad ? `Casa ${u.unidades.find((x) => x.id === unidad)!.numero}` : lugar!;
  after(() => avisarAStaff(u.id, {
    titulo: `Reporte nuevo: ${nombreCategoria(categoria)} · ${casa}`,
    cuerpo: corto(descripcion),
    url: `/reportes/${id}`,
    tipo: "aviso",
  }));
  revalidatePath("/reportes");
  redirect(`/reportes/${id}`);
}

export async function responder(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await usuarioActual();
  const ticket = String(f.get("ticket") ?? "");
  const texto = String(f.get("texto") ?? "").trim().slice(0, 2000);
  if (!UUID.test(ticket)) return { ok: false, mensaje: "Reporte no encontrado." };
  if (texto.length < 1) return { ok: false, mensaje: "Escribe tu mensaje." };
  let autor: string;
  try {
    autor = await comoUsuario(u.id, async (db) => {
      const t = (await db.query<{ abierto_por: string; estado: string }>(
        "select abierto_por, estado from tickets where id = $1", [ticket])).rows[0];
      if (!t) throw new Error("Reporte no encontrado.");
      if (t.estado === "cerrado") throw new Error("El reporte está cerrado. Abre uno nuevo si el problema sigue.");
      await db.query("insert into ticket_mensajes (ticket_id, autor_id, texto) values ($1, auth.uid(), $2)", [ticket, texto]);
      return t.abierto_por;
    });
  } catch (e) {
    return { ok: false, mensaje: frase(mensajeError(e)) };
  }
  const staff = u.rol === "admin" || u.rol === "comite";
  const aviso = { cuerpo: corto(texto), url: `/reportes/${ticket}`, tipo: "aviso" as const };
  after(() => staff
    ? avisarA([autor], u.id, { ...aviso, titulo: "La administración respondió tu reporte" })
    : avisarAStaff(u.id, { ...aviso, titulo: "Respuesta en un reporte" }));
  revalidatePath(`/reportes/${ticket}`);
  return { ok: true, mensaje: "Mensaje enviado." };
}

export async function cambiarEstado(_: Resultado, f: FormData): Promise<Resultado> {
  const u = await exigirRol("admin", "comite");
  const ticket = String(f.get("ticket") ?? "");
  const estado = String(f.get("estado") ?? "") as EstadoReporte;
  if (!UUID.test(ticket) || !(estado in ESTADOS_REPORTE)) return { ok: false, mensaje: "Datos inválidos." };
  let autor: string | undefined;
  try {
    autor = await comoUsuario(u.id, async (db) => (await db.query<{ abierto_por: string }>(
      "update tickets set estado = $2, updated_at = now() where id = $1 returning abierto_por", [ticket, estado])).rows[0]?.abierto_por);
  } catch (e) {
    return { ok: false, mensaje: frase(mensajeError(e)) };
  }
  if (!autor) return { ok: false, mensaje: "Reporte no encontrado." };
  const nombre = ESTADOS_REPORTE[estado].nombre.toLowerCase();
  after(() => avisarA([autor!], u.id, { titulo: `Tu reporte está ${nombre}`, cuerpo: "Toca para ver el detalle.", url: `/reportes/${ticket}`, tipo: "aviso" }));
  revalidatePath(`/reportes/${ticket}`);
  revalidatePath("/reportes");
  return { ok: true, mensaje: `Reporte marcado como ${nombre}.` };
}
