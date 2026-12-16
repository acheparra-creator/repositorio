"use client";
import { startTransition, useActionState, useState } from "react";
import { reducirImagen } from "@/lib/reducirImagen";
import { CATEGORIAS_REPORTE, MAX_FOTO, MAX_FOTOS } from "@/lib/reportes";
import { crearReporte, type Resultado } from "../actions";

type Props = { unidades: { id: string; numero: string }[] };
type Foto = { blob: Blob; vista: string };

export function FormularioReporte({ unidades }: Props) {
  const [res, accion, enviando] = useActionState<Resultado, FormData>(crearReporte, null);
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [donde, setDonde] = useState(unidades[0]?.id ?? "comun");
  const [error, setError] = useState<string | null>(null);

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const nuevas = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (fotos.length + nuevas.length > MAX_FOTOS) { setError(`Máximo ${MAX_FOTOS} fotos.`); return; }
    try {
      const listas: Foto[] = [];
      for (const f of nuevas) {
        if (!f.type.startsWith("image/")) { setError("Solo fotos."); return; }
        const blob = await reducirImagen(f, 1280, 0.7);
        if (blob.size > MAX_FOTO) { setError("Una foto pesa demasiado. Intenta con otra."); return; }
        listas.push({ blob, vista: URL.createObjectURL(blob) });
      }
      setFotos((x) => [...x, ...listas]);
    } catch {
      setError("No pude leer esa foto.");
    }
  }

  function quitar(i: number) {
    URL.revokeObjectURL(fotos[i].vista);
    setFotos((x) => x.filter((_, j) => j !== i));
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    fd.delete("original");
    fotos.forEach((x, i) => fd.append("foto", x.blob, `foto-${i + 1}.jpg`));
    startTransition(() => accion(fd));
  }

  const mensaje = error ?? (res && !res.ok ? res.mensaje : null);
  return (
    <form onSubmit={enviar} className="card space-y-4">
      <div>
        <label htmlFor="categoria" className="field-label">¿De qué se trata?</label>
        <select id="categoria" name="categoria" required defaultValue="" className="field-input">
          <option value="" disabled>Elige una opción</option>
          {CATEGORIAS_REPORTE.map((c) => <option key={c.valor} value={c.valor}>{c.nombre}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="donde" className="field-label">¿Dónde?</label>
        <select id="donde" name="donde" value={donde} onChange={(e) => setDonde(e.target.value)} className="field-input">
          {unidades.map((u) => <option key={u.id} value={u.id}>En mi casa ({u.numero})</option>)}
          <option value="comun">En un área común o la calle</option>
        </select>
      </div>
      <div>
        <label htmlFor="lugar" className="field-label">{donde === "comun" ? "¿En qué parte?" : "Lugar exacto (opcional)"}</label>
        <input id="lugar" name="lugar" maxLength={80} required={donde === "comun"}
          placeholder={donde === "comun" ? "Ej. alberca, frente a la casa 12" : "Ej. cochera, banqueta"} className="field-input" />
      </div>
      <div>
        <label htmlFor="descripcion" className="field-label">Describe qué pasa</label>
        <textarea id="descripcion" name="descripcion" required rows={4} maxLength={2000} className="field-input min-h-28 py-3" />
      </div>
      <div>
        <label htmlFor="original" className="field-label">Fotos (opcional, hasta {MAX_FOTOS})</label>
        <input id="original" name="original" type="file" accept="image/*" multiple onChange={elegir}
          disabled={fotos.length >= MAX_FOTOS} data-testid="fotos-input" className="field-input py-3" />
        {fotos.length > 0 && (
          <ul className="mt-3 grid grid-cols-3 gap-2" data-testid="vistas">
            {fotos.map((x, i) => (
              <li key={x.vista} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) */}
                <img src={x.vista} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-[12px] border border-border object-cover" />
                <button type="button" onClick={() => quitar(i)} className="btn btn-secondary mt-1 w-full px-2">Quitar</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {mensaje && <p role="alert" data-testid="error" className="rounded-[12px] bg-danger-soft p-3 font-semibold text-danger">✕ {mensaje}</p>}
      <button disabled={enviando} className="btn btn-primary btn-lg w-full">{enviando ? "Enviando…" : "Enviar reporte"}</button>
    </form>
  );
}
