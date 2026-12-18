// Prueba de extremo a extremo de la primera parte: pases de visita y caseta.
// Requiere la app corriendo con la base local de desarrollo (scripts/db-reset.sh).
//   BASE=http://localhost:3100 node e2e/primera-parte.mjs
import { createRequire } from "node:module";
// Playwright viene preinstalado globalmente; require respeta NODE_PATH (import no).
const { chromium } = createRequire(import.meta.url)("playwright");
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const BASE = process.env.BASE ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS; // carpeta opcional para capturas
const tmp = mkdtempSync(join(tmpdir(), "e2e-"));
let n = 0;
const ok = (m) => console.log(`✓ ${++n}. ${m}`);

const browser = await chromium.launch();
const movil = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const tableta = { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 };

async function entrar(ctx, nombre) {
  const p = await ctx.newPage();
  await p.goto(`${BASE}/entrar`);
  await p.getByRole("button", { name: new RegExp(nombre) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/entrar"));
  if (nombre.startsWith("Guardia")) await p.getByTestId("activar-sonido").click(); // empezar turno
  return p;
}

async function crearPase(p, nombre, desde = "00:00", hasta = "23:59") {
  await p.goto(`${BASE}/pases/nuevo`);
  await p.getByLabel("Nombre de la visita").fill(nombre);
  await p.getByLabel("Llega desde").fill(desde);
  await p.getByLabel("Hasta").fill(hasta);
  await p.getByRole("button", { name: "Crear pase" }).click();
  return guardarQr(p, nombre);
}

async function guardarQr(p, nombre) {
  const img = p.getByTestId("qr");
  await img.waitFor();
  const src = await img.getAttribute("src");
  const file = join(tmp, `${nombre.replace(/\W+/g, "_")}-${Date.now()}.png`);
  writeFileSync(file, Buffer.from(src.split(",")[1], "base64"));
  return file;
}

async function escanear(caseta, archivo) {
  await caseta.getByTestId("foto-qr").setInputFiles(archivo);
  const v = caseta.getByTestId("veredicto");
  await v.waitFor();
  const texto = (await v.innerText()).replace(/\s+/g, " ");
  await v.click();
  await v.waitFor({ state: "detached" });
  return texto;
}

try {
  // Residente
  const ctxR = await browser.newContext(movil);
  const res = await entrar(ctxR, "casa 23");
  assert.match(await res.textContent("body"), /Crear pase de visita/);
  ok("residente entra y ve su inicio");

  // Error de validación: salida antes de llegada
  await res.goto(`${BASE}/pases/nuevo`);
  await res.getByLabel("Nombre de la visita").fill("Prueba horas");
  await res.getByLabel("Llega desde").fill("18:00");
  await res.getByLabel("Hasta").fill("10:00");
  await res.getByRole("button", { name: "Crear pase" }).click();
  await res.getByTestId("error").waitFor();
  assert.match(await res.getByTestId("error").innerText(), /después/);
  ok("rechaza un pase con salida antes de la llegada");

  const qr1 = await crearPase(res, "Laura Visita");
  if (SHOTS) await res.screenshot({ path: join(SHOTS, "1-qr-residente.png"), fullPage: true });
  ok("crea pase de visita y muestra QR");

  // Residente no entra a caseta
  await res.goto(`${BASE}/caseta`);
  assert.equal(new URL(res.url()).pathname, "/");
  ok("un residente no puede abrir la caseta");

  // Guardia
  const ctxG = await browser.newContext(tableta);
  const caseta = await entrar(ctxG, "Guardia");
  assert.equal(new URL(caseta.url()).pathname, "/caseta");
  ok("el guardia entra directo a la caseta");

  let t = await escanear(caseta, qr1);
  assert.match(t, /ADELANTE/); assert.match(t, /Laura Visita/); assert.match(t, /Casa 23/);
  ok(`QR válido → "${t.slice(0, 50)}…"`);

  await caseta.getByTestId("foto-qr").setInputFiles(qr1);
  await caseta.getByTestId("veredicto").waitFor();
  if (SHOTS) await caseta.screenshot({ path: join(SHOTS, "3-caseta-no-pasa.png") });
  t = (await caseta.getByTestId("veredicto").innerText()).replace(/\s+/g, " ");
  await caseta.getByTestId("veredicto").click();
  assert.match(t, /NO PASA/); assert.match(t, /ya usado/);
  ok("el mismo QR por segunda vez → NO PASA, pase ya usado");

  // Pase revocado
  const qr2 = await crearPase(res, "Pase Revocado");
  await res.goto(`${BASE}/pases`);
  res.once("dialog", (d) => d.accept());
  await res.getByTestId("pase").filter({ hasText: "Pase Revocado" }).getByRole("button", { name: "Revocar" }).click();
  await res.getByTestId("pase").filter({ hasText: "Pase Revocado" }).getByText("Revocado", { exact: false }).last().waitFor();
  t = await escanear(caseta, qr2);
  assert.match(t, /NO PASA/); assert.match(t, /revocado/);
  ok("pase revocado por el residente → NO PASA");

  // QR regenerado: el viejo deja de servir
  const qrViejo = await crearPase(res, "Pase Rotado");
  await res.goto(`${BASE}/pases`);
  await res.getByTestId("pase").filter({ hasText: "Pase Rotado" }).getByRole("button", { name: "Ver QR nuevo" }).click();
  const qrNuevo = await guardarQr(res, "Pase Rotado nuevo");
  t = await escanear(caseta, qrViejo);
  assert.match(t, /NO PASA/); assert.match(t, /inválido/);
  t = await escanear(caseta, qrNuevo);
  assert.match(t, /ADELANTE/);
  ok("tras generar QR nuevo, el viejo es inválido y el nuevo pasa");

  // Foto sin QR
  const sinQr = join(tmp, "sin-qr.png");
  await res.screenshot({ path: sinQr, clip: { x: 0, y: 0, width: 200, height: 60 } });
  t = await escanear(caseta, sinQr);
  assert.match(t, /No se encontró un QR/);
  ok("foto sin QR → aviso claro, no se registra acceso");

  await caseta.reload();
  const filas = await caseta.getByTestId("bitacora").locator("tbody tr").count();
  assert.equal(filas, 5);
  if (SHOTS) await caseta.screenshot({ path: join(SHOTS, "4-caseta-bitacora.png") });
  ok("la bitácora registra los 5 intentos (2 permitidos, 3 rechazados)");

  await caseta.getByTestId("foto-qr").setInputFiles(await crearPase(res, "Jose Captura"));
  await caseta.getByTestId("veredicto").waitFor();
  if (SHOTS) await caseta.screenshot({ path: join(SHOTS, "2-caseta-adelante.png") });
  await caseta.getByTestId("veredicto").click();

  // Administración
  const ctxA = await browser.newContext(movil);
  const adm = await entrar(ctxA, "Admin");
  await adm.goto(`${BASE}/admin`);
  await adm.getByLabel("Nombre completo").fill("Vecino Nuevo Prueba");
  await adm.getByLabel("Casa").selectOption({ label: "Casa 12" });
  await adm.getByRole("button", { name: "Dar de alta" }).click();
  await adm.getByTestId("resultado-alta").filter({ hasText: "quedó dado de alta" }).waitFor();
  ok("la administración da de alta a un residente en la casa 12");

  await adm.getByLabel("Nombre completo").fill("Otro Titular");
  await adm.getByLabel("Casa").selectOption({ label: "Casa 23" });
  await adm.getByRole("button", { name: "Dar de alta" }).click();
  await adm.getByTestId("resultado-alta").filter({ hasText: "ya tiene titular" }).waitFor();
  ok("no permite un segundo titular en la misma casa");

  const nuevo = await entrar(await browser.newContext(movil), "Vecino Nuevo Prueba");
  assert.match(await nuevo.textContent("body"), /Casa 12/);
  ok("el residente nuevo entra y ve su casa");

  // Residente no entra a administración
  await res.goto(`${BASE}/admin`);
  assert.equal(new URL(res.url()).pathname, "/");
  ok("un residente no puede abrir la administración");

  console.log(`\nTodas las pruebas pasaron (${n}).`);
} catch (e) {
  console.error("\n✕ FALLA:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
