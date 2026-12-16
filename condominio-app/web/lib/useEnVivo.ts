"use client";
import { useEffect, useRef } from "react";

// Llama a `alCambiar` cuando la base avisa por SSE, y además cada `respaldoMs`
// por si la conexión en vivo se cae sin avisar.
export function useEnVivo(canales: string[], alCambiar: () => void, respaldoMs = 15000) {
  const fn = useRef(alCambiar);
  useEffect(() => { fn.current = alCambiar; });
  const clave = canales.join(",");
  useEffect(() => {
    const es = new EventSource("/api/eventos");
    const h = () => fn.current();
    for (const c of clave.split(",")) es.addEventListener(c, h);
    es.addEventListener("open", h);
    const t = setInterval(h, respaldoMs);
    return () => { es.close(); clearInterval(t); };
  }, [clave, respaldoMs]);
}
