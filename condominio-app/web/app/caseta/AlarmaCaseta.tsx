"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEnVivo } from "@/lib/useEnVivo";
import { cerrarAlerta, tomarAlerta } from "@/app/alertas/actions";

type Alerta = { id: string; tipo: string; unidad: string | null; nombre: string | null; creada: string; lat: number | null; lng: number | null; atiende: string | null; tomada: boolean };
const TIPOS: Record<string, string> = { emergencia: "Emergencia", intruso: "Intruso", medica: "Emergencia médica", incendio: "Incendio" };

// Sirena con Web Audio. El navegador solo permite sonido después de un toque en la página.
function useSirena() {
  const ac = useRef<AudioContext | null>(null);
  const osc = useRef<OscillatorNode | null>(null);
  const [habilitado, setHabilitado] = useState(false);
  const habilitar = useCallback(() => {
    ac.current ??= new AudioContext();
    void ac.current.resume().then(() => setHabilitado(ac.current!.state === "running"));
  }, []);
  const sonar = useCallback((on: boolean) => {
    const c = ac.current;
    if (!c) return;
    if (on && !osc.current) {
      const o = c.createOscillator(); const g = c.createGain(); const lfo = c.createOscillator(); const lg = c.createGain();
      o.type = "sawtooth"; o.frequency.value = 750; lfo.frequency.value = 1.2; lg.gain.value = 300;
      lfo.connect(lg); lg.connect(o.frequency); g.gain.value = 0.35; o.connect(g); g.connect(c.destination);
      o.start(); lfo.start(); osc.current = o;
    } else if (!on && osc.current) { osc.current.stop(); osc.current = null; }
  }, []);
  return { habilitado, habilitar, sonar };
}

export function AlarmaCaseta() {
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [silenciadas, setSilenciadas] = useState<Set<string>>(new Set());
  const { habilitado, habilitar, sonar } = useSirena();

  const cargar = useCallback(async () => {
    const r = await fetch("/api/alertas", { cache: "no-store" });
    if (r.ok) setAlertas(await r.json());
  }, []);
  useEnVivo(["alertas_panico"], cargar, 5000);

  // La sirena suena mientras haya una alerta que nadie ha tomado.
  const sinAtender = alertas.some((a) => !a.tomada && !silenciadas.has(a.id));
  useEffect(() => { sonar(sinAtender); }, [sinAtender, sonar]);
  useEffect(() => () => sonar(false), [sonar]);

  return (
    <>
      {!habilitado && (
        <button onClick={habilitar} data-testid="activar-sonido"
          className="btn btn-lg w-full bg-warning-soft text-warning">🔈 Toca aquí para activar el sonido de alarmas</button>
      )}
      {alertas.length > 0 && (
        <div role="alert" data-testid="alarma-caseta"
          className="fixed inset-0 z-[60] flex flex-col gap-4 overflow-y-auto bg-caseta-alerta p-6 text-white">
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
                  <button onClick={() => { habilitar(); tomarAlerta(a.id).then(cargar); }}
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
