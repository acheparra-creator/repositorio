"use client";
import { startTransition, useActionState } from "react";

type Res = { ok: boolean; mensaje: string } | null;
type Props = {
  accion: (prev: Res, f: FormData) => Promise<Res>;
  boton: string;
  children?: React.ReactNode;
  variante?: "primary" | "secondary" | "danger";
  confirmar?: string;
  className?: string;
  testid?: string;
};

// Formulario de una acción del servidor con su mensaje de resultado.
export function FormAccion({ accion, boton, children, variante = "primary", confirmar, className = "space-y-4", testid }: Props) {
  const [res, enviar, enviando] = useActionState<Res, FormData>(accion, null);
  return (
    // onSubmit en vez de action: React 19 vacía el formulario tras cada envío y, si hubo
    // un error, la persona perdería lo que escribió.
    <form className={className} data-testid={testid}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmar && !window.confirm(confirmar)) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => enviar(fd));
      }}>
      {children}
      <button disabled={enviando} className={`btn btn-${variante} w-full`}>{enviando ? "Un momento…" : boton}</button>
      {res && (
        <p role={res.ok ? "status" : "alert"} data-testid="resultado"
          className={`rounded-[12px] p-3 font-semibold ${res.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
          {res.ok ? "✓" : "✕"} {res.mensaje}
        </p>
      )}
    </form>
  );
}
