// Sirena de la caseta y botón de cerrar sesión. El navegador exige un toque para dejar sonar, como en un teléfono.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS;
const browser = await chromium.launch();
// Regla de los teléfonos: un audio solo suena si se encendió con un toque; después, ese mismo audio puede repetirse.
const comoTelefono = () => {
  const original = HTMLMediaElement.prototype.play, permitidos = new WeakSet();
  let toque = -1e9; // Playwright simula activación al evaluar: solo cuentan los clics de verdad
  addEventListener("click", (e) => { if (e.isTrusted) toque = performance.now(); }, true);
  HTMLMediaElement.prototype.play = function () {
    if (performance.now() - toque < 1000) permitidos.add(this);
    return permitidos.has(this) ? original.call(this) : Promise.reject(new DOMException("sin toque", "NotAllowedError"));
  };
};
let n = 0; const ok = (m) => console.log(`✓ ${++n}. ${m}`);
const foto = (p, f) => SHOTS ? p.screenshot({ path: `${SHOTS}/${f}.png` }) : null;
async function entrar(nombre) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(comoTelefono);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/entrar`);
  await p.getByRole("button", { name: new RegExp(nombre) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/entrar"));
  return p;
}
const suena = (p) => p.waitForFunction(() => { const a = document.querySelector('[data-testid="sirena"]'); return a && !a.paused && a.currentTime > 0.1 && !a.muted && a.volume === 1; }, null, { timeout: 9000 });
const calla = (p) => p.waitForFunction(() => document.querySelector('[data-testid="sirena"]')?.paused !== false, null, { timeout: 9000 });
const sos = async (p) => { await p.goto(`${BASE}/`); await p.getByTestId("panico").focus(); await p.keyboard.press("Enter"); await p.getByTestId("panico-enviada").waitFor({ timeout: 15000 }); };
try {
  const g = await entrar("Guardia"), r = await entrar("casa 23");
  await g.getByTestId("activar-sonido").waitFor(); await foto(g, "empezar-turno");
  await g.getByTestId("activar-sonido").click(); await suena(g); await calla(g);
  await g.getByTestId("alarma-lista").waitFor(); await foto(g, "caseta");
  ok("al empezar turno suena la sirena un segundo y queda encendida");

  await sos(r); await g.getByTestId("alarma-caseta").waitFor({ timeout: 9000 }); await suena(g); await foto(g, "alarma");
  await g.waitForTimeout(5000); await suena(g);
  ok("con el SOS la sirena suena y no se detiene sola");
  await g.evaluate(() => document.querySelector('[data-testid="sirena"]').pause()); await suena(g);
  ok("si algo corta el sonido, se retoma solo");
  await g.getByRole("button", { name: "Voy en camino" }).click(); await calla(g);
  ok("al tocar 'Voy en camino' se calla");
  await g.getByRole("button", { name: "Atendida" }).click(); await g.getByTestId("alarma-caseta").waitFor({ state: "detached" });

  await g.getByTestId("caseta-reportar").click(); await g.waitForURL(/reportes/);
  assert.equal(await g.getByTestId("activar-sonido").count(), 0);
  await sos(r); await g.getByTestId("alarma-caseta").waitFor({ timeout: 9000 }); await suena(g);
  ok("también suena si el guardia está en otra pantalla de la app");

  const h = await g.context().newPage(); await h.goto(`${BASE}/caseta`); // abierta desde cero: sin permiso de sonido
  await h.getByTestId("encender-en-alerta").waitFor({ timeout: 9000 }); await foto(h, "sin-permiso");
  await h.getByTestId("encender-en-alerta").click(); await suena(h);
  ok("si la app se abre en plena alerta, un toque hace sonar la sirena");
  await h.getByRole("button", { name: "Atendida" }).click(); await calla(h);

  await r.goto(`${BASE}/pases`); assert.equal(await r.getByText(/^(Salir|Cerrar sesión)$/).count(), 0);
  await r.goto(`${BASE}/`); assert.equal(await r.getByText("Salir", { exact: true }).count(), 0);
  const c = r.getByRole("button", { name: "Cerrar sesión" }); await c.click(); await foto(r, "cerrar");
  const si = await r.getByRole("button", { name: "Sí, salir" }).boundingBox(), barra = await r.getByTestId("panico").boundingBox();
  assert.ok(si.y + si.height < barra.y, "la barra del SOS tapa la confirmación");
  await r.getByRole("button", { name: "No, quedarme" }).click(); await c.waitFor();
  await c.click(); await r.getByRole("button", { name: "Sí, salir" }).click(); await r.waitForURL(/entrar/);
  ok("cerrar sesión solo está al final del inicio y pide confirmar");
  console.log(`\n${n} pasos OK`);
} catch (e) { console.error("FALLA:", e.message.slice(0, 600)); process.exitCode = 1; }
finally { await browser.close(); }
