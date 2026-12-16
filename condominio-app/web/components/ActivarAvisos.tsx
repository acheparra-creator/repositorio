"use client";
import { useEffect, useState } from "react";
import { guardarSuscripcion } from "@/app/alertas/actions";

function base64ABytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

// Pide permiso para avisos de emergencia en este teléfono.
export function ActivarAvisos({ llavePublica }: { llavePublica: string | null }) {
  const [estado, setEstado] = useState<"cargando" | "no-soporta" | "ios-instalar" | "listo" | "activo" | "bloqueado">("cargando");
  useEffect(() => {
    async function revisar() {
      await Promise.resolve();
      const ios = /iPhone|iPad/.test(navigator.userAgent);
      const instalada = window.matchMedia("(display-mode: standalone)").matches;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) { setEstado(ios && !instalada ? "ios-instalar" : "no-soporta"); return; }
      if (Notification.permission === "denied") { setEstado("bloqueado"); return; }
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        setEstado((await reg.pushManager.getSubscription()) ? "activo" : "listo");
      } catch { setEstado("no-soporta"); }
    }
    void revisar();
  }, []);

  async function activar() {
    if (!llavePublica) return;
    const permiso = await Notification.requestPermission();
    if (permiso !== "granted") { setEstado("bloqueado"); return; }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ABytes(llavePublica) });
    const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
    const r = await guardarSuscripcion(j);
    setEstado(r.ok ? "activo" : "listo");
  }

  if (!llavePublica || estado === "cargando" || estado === "activo") return null;
  const textos = {
    "no-soporta": "Este navegador no recibe avisos de emergencia. La caseta sí recibe tus alertas.",
    "ios-instalar": "En iPhone: toca Compartir y luego \"Agregar a inicio\" para recibir avisos de emergencia.",
    bloqueado: "Bloqueaste los avisos. Actívalos en los ajustes del navegador para enterarte de emergencias.",
  } as const;
  return (
    <div className="card bg-warning-soft text-warning">
      {estado === "listo" ? (
        <>
          <p className="font-semibold">Recibe avisos si un vecino pide ayuda.</p>
          <button onClick={activar} className="btn btn-secondary mt-2">Activar avisos de emergencia</button>
        </>
      ) : <p>{textos[estado]}</p>}
    </div>
  );
}
