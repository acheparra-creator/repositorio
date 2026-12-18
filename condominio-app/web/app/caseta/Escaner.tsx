"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import { validarPase, type Veredicto } from "./actions";

const SEGUNDOS_VEREDICTO = 6;

function leerQr(img: CanvasImageSource, w: number, h: number, canvas: HTMLCanvasElement) {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const datos = ctx.getImageData(0, 0, w, h);
  return jsQR(datos.data, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
}

// Tonos propios generados con Web Audio: agudo doble = adelante, grave largo = no pasa.
function sonar(ok: boolean) {
  try {
    const ac = new AudioContext();
    const tonos = ok ? [[880, 0], [1320, 0.15]] : [[220, 0], [180, 0.25]];
    for (const [f, t] of tonos) {
      const o = ac.createOscillator(); const g = ac.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(0.25, ac.currentTime + t);
      o.start(ac.currentTime + t); o.stop(ac.currentTime + t + (ok ? 0.12 : 0.35));
    }
    setTimeout(() => void ac.close(), 1500); // el iPhone solo permite unos cuantos abiertos
  } catch {}
}

export function Escaner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ocupado = useRef(false);
  const [camara, setCamara] = useState<"apagada" | "activa" | "error">("apagada");
  const [veredicto, setVeredicto] = useState<Veredicto | null>(null);
  const [validando, setValidando] = useState(false);

  const procesar = useCallback(async (token: string) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setValidando(true);
    const v = await validarPase(token);
    setValidando(false);
    setVeredicto(v);
    sonar(v.permitido);
    router.refresh();
    setTimeout(() => { setVeredicto(null); ocupado.current = false; }, SEGUNDOS_VEREDICTO * 1000);
  }, [router]);

  async function encender() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      if (video.current) { video.current.srcObject = s; await video.current.play(); }
      setCamara("activa");
    } catch {
      setCamara("error");
    }
  }

  useEffect(() => {
    if (camara !== "activa") return;
    const id = setInterval(() => {
      const v = video.current;
      if (!v || ocupado.current || v.readyState < 2) return;
      const w = Math.min(640, v.videoWidth); const h = Math.round((w / v.videoWidth) * v.videoHeight);
      const t = leerQr(v, w, h, canvas.current!);
      if (t) procesar(t);
    }, 250);
    return () => clearInterval(id);
  }, [camara, procesar]);

  async function desdeFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const bmp = await createImageBitmap(f);
    const escala = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
    const t = leerQr(bmp, Math.round(bmp.width * escala), Math.round(bmp.height * escala), canvas.current!);
    if (t) procesar(t);
    else setVeredicto({ permitido: false, motivo: "No se encontró un QR en la foto", nombre: null, unidad: null, tipo: null, pase_id: null, tiene_foto: false });
  }

  return (
    <section className="space-y-4">
      <div className="overflow-hidden rounded-[20px] bg-caseta-surface">
        <video ref={video} playsInline muted className={camara === "activa" ? "block aspect-video w-full object-cover" : "hidden"} />
        {camara !== "activa" && (
          <div className="flex aspect-video flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="text-[22px] font-bold">Escanear pase</p>
            {camara === "error" && (
              <p className="text-caseta-text-muted">No se pudo abrir la cámara. Revisa el permiso o usa una foto.</p>
            )}
            <button onClick={encender} className="btn btn-lg bg-caseta-ok text-white">Encender cámara</button>
          </div>
        )}
      </div>
      <label className="btn btn-lg w-full cursor-pointer border-2 border-caseta-text-muted text-caseta-text">
        Leer QR desde una foto
        <input type="file" accept="image/*" capture="environment" onChange={desdeFoto} className="sr-only" data-testid="foto-qr" />
      </label>
      {validando && <p className="text-center text-caseta-text-muted">Validando…</p>}
      <canvas ref={canvas} className="hidden" />

      {veredicto && (
        <div role={veredicto.permitido ? "status" : "alert"} data-testid="veredicto"
          onClick={() => { setVeredicto(null); ocupado.current = false; }}
          className={`fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center gap-3 p-6 text-center text-white ${veredicto.permitido ? "bg-caseta-ok" : "bg-caseta-no"}`}>
          <div aria-hidden className="text-[96px] leading-none">{veredicto.permitido ? "✓" : "✕"}</div>
          <p className="text-[clamp(40px,9vw,64px)] font-extrabold leading-tight">{veredicto.permitido ? "ADELANTE" : "NO PASA"}</p>
          {!veredicto.permitido && <p className="text-[28px] font-bold">{veredicto.motivo}</p>}
          {veredicto.tiene_foto && veredicto.pase_id && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/pases/${veredicto.pase_id}/foto`} alt={`Foto de ${veredicto.nombre}`} data-testid="foto-trabajador"
              className="size-60 rounded-[20px] border-4 border-white object-cover" />
          )}
          {veredicto.nombre && (
            <p className="text-[28px] font-bold">{veredicto.nombre}{veredicto.unidad ? ` · Casa ${veredicto.unidad}` : ""}</p>
          )}
          {veredicto.tipo && <p className="text-[22px]">{veredicto.tipo === "unico" ? "Pase de visita" : "Pase de trabajador"}</p>}
          <p className="mt-6 text-[18px] opacity-90">Toca para seguir escaneando</p>
        </div>
      )}
    </section>
  );
}
