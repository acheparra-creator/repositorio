"use client";
import { useActionState } from "react";
import { nuevoQr, type ResultadoPase } from "./actions";
import { TarjetaQr } from "@/components/TarjetaQr";

export function BotonNuevoQr({ id }: { id: string }) {
  const [res, accion, enviando] = useActionState<ResultadoPase, FormData>(nuevoQr, null);
  if (res?.ok) return <div className="w-full"><TarjetaQr {...res} /></div>;
  return (
    <form action={accion}>
      <input type="hidden" name="id" value={id} />
      <button disabled={enviando} className="btn btn-secondary">{enviando ? "Generando…" : "Ver QR nuevo"}</button>
      {res && !res.ok && <p role="alert" className="mt-2 text-danger">✕ {res.error}</p>}
    </form>
  );
}
