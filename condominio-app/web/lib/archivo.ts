import "server-only";

export type TipoArchivo = "image/jpeg" | "image/png" | "application/pdf";
export const MAX_ARCHIVO = 1024 * 1024; // 1 MB, igual que en la base

// Tipo real por los primeros bytes (no por el nombre ni lo que diga el navegador).
export function tipoArchivo(b: Buffer, permitirPdf = true): TipoArchivo | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (permitirPdf && b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  return null;
}

// Lee un archivo de un formulario. null = no vino; string = error legible.
export async function leerArchivo(v: FormDataEntryValue | null): Promise<{ datos: Buffer; tipo: TipoArchivo } | null | string> {
  if (!v || typeof v === "string" || v.size === 0) return null;
  if (v.size > MAX_ARCHIVO) return "El archivo pesa más de 1 MB. Si es PDF, toma mejor una captura de pantalla.";
  const datos = Buffer.from(await v.arrayBuffer());
  const tipo = tipoArchivo(datos);
  if (!tipo) return "Solo se aceptan fotos (JPG o PNG) o PDF.";
  return { datos, tipo };
}

// Respuesta para ver un archivo guardado. PDF se descarga (no se abre en la página) por seguridad.
export function responderArchivo(datos: Buffer, tipo: string, nombre: string) {
  const pdf = tipo === "application/pdf";
  return new Response(new Uint8Array(datos), {
    headers: {
      "Content-Type": tipo,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Content-Disposition": `${pdf ? "attachment" : "inline"}; filename="${nombre}.${pdf ? "pdf" : tipo === "image/png" ? "png" : "jpg"}"`,
    },
  });
}
