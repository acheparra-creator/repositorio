"use client";
import { startTransition, useActionState, useState } from "react";
import { crearPaseTrabajador, type ResultadoTrabajador } from "../actions";
import { TarjetaQr } from "@/components/TarjetaQr";

const DIAS = [["L", "lunes"], ["M", "martes"], ["M", "miércoles"], ["J", "jueves"], ["V", "viernes"], ["S", "sábado"], ["D", "domingo"]];

// Reduce la foto en el teléfono: máximo 480 px y JPEG, para que pese poco.
async function reducir(f: File): Promise<Blob> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b!), "image/jpeg", 0.75));
}

type Props = { unidades: { id: string; numero: string }[]; venceDefecto: string; venceMax: string; hoy: string };

export function Formulario({ unidades, venceDefecto, venceMax, hoy }: Props) {
  const [res, accion, enviando] = useActionState<ResultadoTrabajador, FormData>(crearPaseTrabajador, null);
  const [dias, setDias] = useState<number[]>([]);
  const [vista, setVista] = useState<string | null>(null);
  const [foto, setFoto] = useState<Blob | null>(null);

  if (res?.ok) return <TarjetaQr {...res} />;

  async function elegirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const b = await reducir(f);
    setFoto(b); setVista(URL.createObjectURL(b));
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.delete("foto-original");
    dias.forEach((d) => fd.append("dias", String(d)));
    if (foto) fd.set("foto", new File([foto], "foto.jpg", { type: "image/jpeg" }));
    startTransition(() => accion(fd));
  }

  return (
    <form onSubmit={enviar} className="card space-y-4">
      {unidades.length > 1 ? (
        <div>
          <label htmlFor="unidad" className="field-label">¿En qué casa trabaja?</label>
          <select id="unidad" name="unidad" className="field-input">
            {unidades.map((x) => <option key={x.id} value={x.id}>Casa {x.numero}</option>)}
          </select>
        </div>
      ) : <input type="hidden" name="unidad" value={unidades[0].id} />}
      <div>
        <label htmlFor="nombre" className="field-label">Nombre del trabajador</label>
        <input id="nombre" name="nombre" required minLength={2} autoComplete="off" className="field-input" />
      </div>
      <div>
        <label htmlFor="motivo" className="field-label">¿A qué viene?</label>
        <select id="motivo" name="motivo" className="field-input">
          {["limpieza", "jardinería", "obra", "mantenimiento", "cuidado de personas", "otro"].map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
        </select>
      </div>
      <div>
        <p id="dias-l" className="field-label">Días que viene</p>
        <div role="group" aria-labelledby="dias-l" className="flex flex-wrap gap-2">
          {DIAS.map(([l, n], i) => {
            const d = i + 1; const on = dias.includes(d);
            return (
              <button key={n} type="button" aria-pressed={on} aria-label={n}
                onClick={() => setDias((x) => on ? x.filter((y) => y !== d) : [...x, d])}
                className={`size-12 rounded-[12px] border-[1.5px] font-bold ${on ? "border-accent bg-accent text-on-accent" : "border-border-input bg-bg"}`}>{l}</button>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="hora_inicio" className="field-label">Entra desde</label>
          <input id="hora_inicio" name="hora_inicio" type="time" required defaultValue="08:00" className="field-input" />
        </div>
        <div>
          <label htmlFor="hora_fin" className="field-label">Hasta</label>
          <input id="hora_fin" name="hora_fin" type="time" required defaultValue="16:00" className="field-input" />
        </div>
      </div>
      <div>
        <label htmlFor="vence" className="field-label">El pase vale hasta</label>
        <input id="vence" name="vence" type="date" required min={hoy} max={venceMax} defaultValue={venceDefecto} className="field-input" />
      </div>
      <div>
        <p className="field-label">Foto de su cara (obligatoria)</p>
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {vista ? <img src={vista} alt="Vista previa de la foto" className="size-24 rounded-[12px] object-cover" /> :
            <div className="flex size-24 items-center justify-center rounded-[12px] bg-surface text-[15px] text-text-muted">Sin foto</div>}
          <label className="btn btn-secondary cursor-pointer">
            {vista ? "Cambiar foto" : "Tomar foto"}
            <input type="file" name="foto-original" accept="image/*" capture="user" onChange={elegirFoto} className="sr-only" data-testid="foto-trabajador-input" />
          </label>
        </div>
        <p className="mt-1 text-[15px] text-text-muted">La caseta la verá al escanear. Así nadie más puede usar el pase.</p>
      </div>
      {res && !res.ok && <p role="alert" data-testid="error" className="rounded-[12px] bg-danger-soft p-3 font-semibold text-danger">✕ {res.error}</p>}
      <button disabled={enviando} className="btn btn-primary btn-lg w-full">{enviando ? "Creando…" : "Crear pase de trabajador"}</button>
    </form>
  );
}
