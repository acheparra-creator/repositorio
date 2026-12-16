"use client";
// Reduce una foto en el teléfono antes de subirla. Un PDF se deja igual.
export async function reducirImagen(f: File, lado = 1600, calidad = 0.75): Promise<Blob> {
  if (f.type === "application/pdf") return f;
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b!), "image/jpeg", calidad));
}
