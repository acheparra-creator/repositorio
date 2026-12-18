// Sirena de la caseta. Un solo <audio> para toda la sesión de la página:
// - como archivo (no Web Audio) suena aunque el iPhone tenga puesto el interruptor de silencio;
// - el navegador exige un toque para permitir sonido, y ese permiso queda en este elemento
//   aunque se cambie de pantalla dentro de la app. Al recargar hay que tocar otra vez.
let audio: HTMLAudioElement | null = null;
let lista = false;
let debeSonar = false;
let bloqueo: WakeLockSentinel | null = null;
const oyentes = new Set<() => void>();

function marcar(v: boolean) {
  if (v === lista) return;
  lista = v;
  oyentes.forEach((f) => f());
}
function elemento() {
  if (!audio) {
    audio = new Audio("/sirena.wav");
    audio.loop = true;
    audio.preload = "auto";
    audio.dataset.testid = "sirena";
    document.body.append(audio);
  }
  return audio;
}

export const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
export const sirenaLista = () => lista;

// Sin esto la pantalla se apaga y el teléfono detiene la página, con todo y alarma.
export async function mantenerPantalla() {
  try {
    if (lista && document.visibilityState === "visible" && (!bloqueo || bloqueo.released))
      bloqueo = await navigator.wakeLock.request("screen");
  } catch {} // no todos los navegadores lo permiten
}

// Llamar desde un toque. Suena un segundo para que el guardia oiga que sirve y ajuste el volumen.
export async function encenderSirena() {
  const sesion = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (sesion) sesion.type = "playback";
  const a = elemento();
  try {
    a.currentTime = 0;
    await a.play();
    marcar(true);
    void mantenerPantalla();
    setTimeout(() => { if (!debeSonar) a.pause(); }, 1000);
  } catch { marcar(false); }
}

// Se puede llamar cada pocos segundos: si una llamada u otra app cortó el sonido, lo retoma.
export function sonarSirena(on: boolean) {
  debeSonar = on;
  if (!on) { audio?.pause(); return; }
  try { navigator.vibrate?.([600, 200, 600]); } catch {}
  const a = elemento();
  if (a.paused) a.play().then(() => marcar(true), () => marcar(false));
}
