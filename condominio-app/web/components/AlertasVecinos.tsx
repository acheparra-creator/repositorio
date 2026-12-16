"use client";
import { useCallback, useState } from "react";
import { useEnVivo } from "@/lib/useEnVivo";

type Alerta = { id: string; tipo: string; unidad: string | null; creada: string; tomada: boolean; mia: boolean };
const TIPOS: Record<string, string> = { emergencia: "Emergencia", intruso: "Intruso", medica: "Emergencia médica", incendio: "Incendio" };

// Aviso visible para los vecinos mientras haya una alerta activa en el condominio.
export function AlertasVecinos() {
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const cargar = useCallback(async () => {
    const r = await fetch("/api/alertas", { cache: "no-store" });
    if (r.ok) setAlertas(await r.json());
  }, []);
  useEnVivo(["alertas_panico"], cargar);
  const otras = alertas.filter((a) => !a.mia);
  if (!otras.length) return null;
  return (
    <section role="alert" data-testid="alerta-vecinos" className="space-y-2 rounded-[20px] bg-danger p-4 text-on-danger">
      {otras.map((a) => (
        <div key={a.id}>
          <p className="text-[22px] font-extrabold">⚠ Alerta en la casa {a.unidad ?? "?"}</p>
          <p>{TIPOS[a.tipo] ?? a.tipo} · {new Date(a.creada).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" })}
            {a.tomada ? " · la caseta va en camino" : ""}</p>
        </div>
      ))}
      <a href="tel:911" className="btn mt-1 bg-white text-danger">Llamar al 911</a>
    </section>
  );
}
