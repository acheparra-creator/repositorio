"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useEnVivo } from "@/lib/useEnVivo";
import { encenderSirena, mantenerPantalla, sirenaLista, sonarSirena, suscribir } from "@/lib/sirena";
import { cerrarAlerta, tomarAlerta } from "@/app/alertas/actions";

type Alerta = { id: string; tipo: string; unidad: string | null; nombre: string | null; creada: string; lat: number | null; lng: number | null; atiende: string | null; tomada: boolean };
const TIPOS: Record<string, string> = { emergencia: "Emergencia", intruso: "Intruso", medica: "Emergencia médica", incendio: "Incendio" };

export function AlarmaCaseta() {
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [silenciadas, setSilenciadas] = useState<Set<string>>(new Set());
  const habilitado = useSyncExternalStore(suscribir, sirenaLista, () => false);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/alertas", { cache: "no-store" });
    if (r.ok) setAlertas(await r.json());
  }, []);
  useEnVivo(["alertas_panico"], cargar, 5000);

  // La sirena suena mientras haya una alerta que nadie ha tomado.
  const sinAtender = alertas.some((a) => !a.tomada && !silenciadas.has(a.id));
  useEffect(() => {
    sonarSirena(sinAtender);
    if (!sinAtender) return;
    const t = setInterval(() => sonarSirena(true), 2000);
    return () => { clearInterval(t); sonarSirena(false); };
  }, [sinAtender]);
  // Al volver a la pantalla: revisar de inmediato si hay alertas y evitar que se apague.
  useEffect(() => {
    const f = () => { if (document.visibilityState === "visible") { void mantenerPantalla(); void cargar(); } };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [cargar]);

  return (
    <>
      {!habilitado ? (
        <button onClick={encenderSirena} data-testid="activar-sonido"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-caseta-bg p-6 text-center text-caseta-text">
          <span aria-hidden className="text-[88px] leading-none">🔊</span>
          <span className="text-[34px] font-extrabold leading-tight">Toca para encender la alarma</span>
          <span className="max-w-[420px] text-[20px] text-caseta-text-muted">Vas a oír la sirena un segundo. Si no la oyes, sube el volumen.</span>
          <span className="btn btn-lg min-w-[260px] bg-caseta-ok text-[24px] text-white">Empezar turno</span>
        </button>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-[12px] bg-caseta-surface px-4 py-2 text-caseta-text">
          <span className="font-bold" data-testid="alarma-lista">🔊 Alarma encendida</span>
          <button onClick={encenderSirena} className="btn px-3 text-caseta-text-muted underline">Probar sonido</button>
        </div>
      )}
      {alertas.length > 0 && (
        <div role="alert" data-testid="alarma-caseta" onClick={() => { if (!habilitado) void encenderSirena(); }}
          className="fixed inset-0 z-[60] flex flex-col gap-4 overflow-y-auto bg-caseta-alerta p-6 text-white">
          {!habilitado && sinAtender && (
            <button className="btn btn-lg min-h-20 w-full shrink-0 bg-white text-[26px] font-extrabold text-caseta-no" data-testid="encender-en-alerta">🔊 TOCA PARA QUE SUENE</button>
          )}
          {alertas.map((a) => (
            <section key={a.id} className="rounded-[20px] border-4 border-white p-5 text-center">
              <p className="text-[clamp(40px,7vw,64px)] font-extrabold leading-tight">⚠ ALERTA · CASA {a.unidad ?? "?"}</p>
              <p className="text-[28px] font-bold">
                {TIPOS[a.tipo] ?? a.tipo} · {new Date(a.creada).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" })}
              </p>
              {a.nombre && <p className="text-[22px]">Activó: {a.nombre}</p>}
              {a.lat !== null && a.lng !== null && (
                <a className="mt-1 inline-block text-[20px] underline" target="_blank" rel="noreferrer"
                  href={`https://maps.google.com/?q=${a.lat},${a.lng}`}>Ver ubicación en el mapa</a>
              )}
              {a.tomada && <p className="mt-2 text-[22px] font-bold">✓ {a.atiende ?? "Caseta"} va en camino</p>}
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                {!a.tomada && (
                  <button onClick={() => tomarAlerta(a.id).then(cargar)}
                    className="btn min-h-16 bg-white px-6 text-[22px] font-extrabold text-caseta-no">Voy en camino</button>
                )}
                <button onClick={() => cerrarAlerta(a.id, "atendida").then(cargar)}
                  className="btn min-h-16 border-[3px] border-white px-6 text-[22px] font-extrabold">Atendida</button>
                <button onClick={() => cerrarAlerta(a.id, "falsa").then(cargar)}
                  className="btn min-h-16 border-[3px] border-white px-6 text-[22px] font-extrabold">Falsa alarma</button>
                {!a.tomada && !silenciadas.has(a.id) && (
                  <button onClick={() => setSilenciadas((s) => new Set(s).add(a.id))}
                    className="btn min-h-16 px-4 text-[18px] underline">Silenciar</button>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
