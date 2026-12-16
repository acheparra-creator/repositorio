"use client";
import { useEffect, useRef, useState } from "react";
import { cambiarTipo, dispararAlerta, marcarFalsa } from "@/app/alertas/actions";

const MANTENER_MS = 3000;
const CUENTA = 10;
type Fase = "reposo" | "presionando" | "cuenta" | "enviando" | "enviada" | "error";

function vibrar(p: number | number[]) { try { navigator.vibrate?.(p); } catch {} }

export function BotonPanico({ casa }: { casa: string }) {
  const [fase, setFase] = useState<Fase>("reposo");
  const [progreso, setProgreso] = useState(0);
  const [seg, setSeg] = useState(CUENTA);
  const [alertaId, setAlertaId] = useState<string | null>(null);
  const [tipo, setTipo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inicio = useRef(0);
  const raf = useRef(0);
  const ubic = useRef<{ lat: number; lng: number } | null>(null);
  const ultimoToque = useRef(0);

  function empezarCuenta() {
    cancelAnimationFrame(raf.current);
    setProgreso(0); setSeg(CUENTA); setFase("cuenta"); vibrar([200, 100, 200]);
    // La ubicación se pide durante la cuenta para no retrasar el envío.
    navigator.geolocation?.getCurrentPosition(
      (p) => { ubic.current = { lat: p.coords.latitude, lng: p.coords.longitude }; },
      () => {}, { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function presionar() {
    const ahora = Date.now();
    if (ahora - ultimoToque.current < 400) { empezarCuenta(); return; } // doble toque
    ultimoToque.current = ahora;
    inicio.current = ahora; setFase("presionando"); vibrar(50);
    const paso = () => {
      const p = Math.min(1, (Date.now() - inicio.current) / MANTENER_MS);
      setProgreso(p);
      if (p >= 1) empezarCuenta(); else raf.current = requestAnimationFrame(paso);
    };
    raf.current = requestAnimationFrame(paso);
  }
  function soltar() {
    if (fase === "presionando") { cancelAnimationFrame(raf.current); setProgreso(0); setFase("reposo"); }
  }

  function enviar() {
    setFase("enviando");
    dispararAlerta({ lat: ubic.current?.lat, lng: ubic.current?.lng }).then((r) => {
      if (r.ok) { setAlertaId(r.id!); setFase("enviada"); vibrar([400, 150, 400]); }
      else { setError(r.error); setFase("error"); }
    });
  }

  useEffect(() => {
    if (fase !== "cuenta") return;
    const t = setTimeout(() => { if (seg <= 1) enviar(); else setSeg((s) => s - 1); }, 1000);
    return () => clearTimeout(t);
  });

  if (fase === "cuenta" || fase === "enviando") {
    return (
      <div role="alertdialog" aria-label="Enviando alerta" data-testid="panico-cuenta"
        className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-danger p-6 text-center text-on-danger">
        <p className="text-[28px] font-bold">Enviando alerta en</p>
        <p className="text-[120px] font-extrabold leading-none" aria-live="assertive">{fase === "enviando" ? "…" : seg}</p>
        <button onClick={() => { setFase("reposo"); setSeg(CUENTA); }} disabled={fase === "enviando"}
          className="btn btn-lg min-w-[240px] bg-white text-[22px] text-danger">Cancelar</button>
      </div>
    );
  }

  if (fase === "enviada" || fase === "error") {
    return (
      <div role="alertdialog" aria-label="Alerta" data-testid="panico-enviada"
        className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 overflow-y-auto bg-danger p-6 text-center text-on-danger">
        {fase === "enviada" ? (
          <>
            <p className="text-[34px] font-extrabold leading-tight">Alerta enviada</p>
            <p className="text-[20px]">La caseta y tus vecinos fueron avisados. Casa {casa}.</p>
          </>
        ) : (
          <>
            <p className="text-[30px] font-extrabold">No se pudo enviar</p>
            <p className="text-[20px]">{error}. Llama al 911 o a la caseta.</p>
          </>
        )}
        <a href="tel:911" className="btn btn-lg min-w-[260px] bg-white text-[24px] text-danger">Llamar al 911</a>
        {fase === "enviada" && alertaId && (
          <>
            <p className="mt-2 font-semibold">¿Qué pasa? (opcional)</p>
            <div className="flex flex-wrap justify-center gap-2">
              {[["intruso", "Intruso"], ["medica", "Médica"], ["incendio", "Incendio"], ["emergencia", "Otra"]].map(([v, t]) => (
                <button key={v} onClick={() => cambiarTipo(alertaId, v).then(() => setTipo(v))}
                  aria-pressed={tipo === v}
                  className={`btn border-2 border-white ${tipo === v ? "bg-white text-danger" : "text-white"}`}>{t}</button>
              ))}
            </div>
            <button onClick={() => marcarFalsa(alertaId).then(() => { setFase("reposo"); setAlertaId(null); setTipo(null); })}
              className="btn mt-4 text-white underline">Fue un error, cancelar alerta</button>
          </>
        )}
        {fase === "error" && <button onClick={() => setFase("reposo")} className="btn text-white underline">Cerrar</button>}
      </div>
    );
  }

  const grados = Math.round(progreso * 360);
  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <button
        aria-label="Botón de pánico. Mantén presionado tres segundos, o toca dos veces, para pedir ayuda."
        data-testid="panico"
        onPointerDown={presionar} onPointerUp={soltar} onPointerLeave={soltar} onPointerCancel={soltar}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); empezarCuenta(); } }}
        className="relative flex size-40 touch-none select-none flex-col items-center justify-center rounded-full bg-danger font-bold text-on-danger shadow-[0_0_0_10px_var(--color-danger-soft)]">
        <span aria-hidden className="absolute -inset-2.5 rounded-full"
          style={{ background: `conic-gradient(var(--color-danger) ${grados}deg, transparent ${grados}deg)`, mask: "radial-gradient(circle, transparent 79px, #000 80px)" }} />
        <span className="text-[32px] leading-none">SOS</span>
        <span className="mt-1 px-4 text-center text-[15px] leading-tight">{fase === "presionando" ? "Sigue presionando…" : "Mantén 3 segundos"}</span>
      </button>
      <p className="text-center text-[15px] text-text-muted">Avisa a la caseta y a los vecinos. Para cancelar tienes 10 segundos.</p>
    </div>
  );
}
