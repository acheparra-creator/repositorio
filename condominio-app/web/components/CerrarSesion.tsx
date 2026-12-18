"use client";
import { useState } from "react";
import { salir } from "@/app/entrar/actions";

// Que la barra del SOS no tape los botones.
const centrar = (e: HTMLElement | null) => e?.scrollIntoView({ block: "center" });

// Al final de la pantalla, en chico y con confirmación: salir obliga a pedir otro código.
export function CerrarSesion({ className = "text-text-muted" }: { className?: string }) {
  const [confirmar, setConfirmar] = useState(false);
  if (!confirmar) return (
    <p className={`text-center ${className}`}>
      <button onClick={() => setConfirmar(true)} className="min-h-12 px-4 text-[14px] underline">Cerrar sesión</button>
    </p>
  );
  return (
    <div ref={centrar} className={`space-y-2 text-center text-[16px] ${className}`}>
      <p>¿Cerrar sesión? Para volver a entrar tendrás que pedir otro código por correo.</p>
      <div className="flex justify-center gap-3">
        <button onClick={() => setConfirmar(false)} className="btn btn-secondary">No, quedarme</button>
        <form action={salir}><button className="btn underline">Sí, salir</button></form>
      </div>
    </div>
  );
}
