// Prueba de extremo a extremo de la segunda parte: pases de trabajador con foto,
// entrada manual, botón de pánico con alarma en caseta y aviso push.
// Requiere la app corriendo con la base local recién reiniciada (scripts/db-reset.sh).
//   NODE_PATH=$(npm root -g) BASE=http://localhost:3100 node e2e/seguridad.mjs
import { createRequire } from "node:module";
import { createServer } from "node:https";
import { readFileSync } from "node:fs";
import { createECDH, randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const pg = require("pg");

const BASE = process.env.BASE ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS;
const tmp = mkdtempSync(join(tmpdir(), "e2e-seg-"));
let n = 0;
const ok = (m) => console.log(`✓ ${++n}. ${m}`);
const hoyIso = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Mexico_City", weekday: "short" })
  .format(new Date()).replace(/Mon|Tue|Wed|Thu|Fri|Sat|Sun/, (d) => ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 })[d]));
const NOMBRES_DIA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

// Receptor falso de push (HTTPS, porque web-push siempre usa TLS): confirma que el
// servidor envía el aviso cifrado. El certificado de prueba lo indica PUSH_CERT/PUSH_KEY,
// y el servidor de la app debe arrancar con NODE_EXTRA_CA_CERTS=$PUSH_CERT.
const recibidos = [];
const receptor = createServer({ cert: readFileSync(process.env.PUSH_CERT), key: readFileSync(process.env.PUSH_KEY) }, (req, res) => {
  const partes = [];
  req.on("data", (c) => partes.push(c));
  req.on("end", () => { recibidos.push({ headers: req.headers, bytes: Buffer.concat(partes).length }); res.writeHead(201).end(); });
}).listen(3999);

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

async function paseTrabajador(p, nombre, dias, foto) {
  await p.goto(`${BASE}/pases/trabajador`);
  await p.getByLabel("Nombre del trabajador").fill(nombre);
  await p.getByLabel("¿A qué viene?").selectOption("jardinería");
  for (const d of dias) await p.getByRole("button", { name: NOMBRES_DIA[d - 1], exact: true }).click();
  await p.getByLabel("Entra desde").fill("00:00");
  await p.getByLabel("Hasta", { exact: true }).fill("23:59");
  if (foto) {
    await p.getByTestId("foto-trabajador-input").setInputFiles(foto);
    await p.getByAltText("Vista previa de la foto").waitFor();
  }
  await p.getByRole("button", { name: "Crear pase de trabajador" }).click();
}

async function guardarQr(p, nombre) {
  const img = p.getByTestId("qr");
  await img.waitFor();
  const file = join(tmp, `${nombre.replace(/\W+/g, "_")}.png`);
  writeFileSync(file, Buffer.from((await img.getAttribute("src")).split(",")[1], "base64"));
  return file;
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {

  // Foto de prueba (una imagen generada, no una persona real)
  const fotoPag = await browser.newPage({ viewport: { width: 400, height: 400 } });
  await fotoPag.setContent('<div style="width:400px;height:400px;background:linear-gradient(135deg,#0f5f66,#e3f1f2);display:flex;align-items:center;justify-content:center;font:bold 60px sans-serif;color:#fff">FOTO</div>');
  const foto = join(tmp, "foto.jpg");
  await fotoPag.screenshot({ path: foto, type: "jpeg" });
  await fotoPag.close();

  const ctxR = await browser.newContext(movil);
  const res = await entrar(ctxR, "casa 23");

  await paseTrabajador(res, "Sin Foto", [hoyIso], null);
  await res.getByTestId("error").waitFor();
  assert.match(await res.getByTestId("error").innerText(), /foto es obligatoria/);
  ok("pase de trabajador sin foto → se rechaza");

  await paseTrabajador(res, "Jose Jardinero", [hoyIso], foto);
  const qrHoy = await guardarQr(res, "jardinero");
  assert.match(await res.textContent("body"), /Pase de trabajador/);
  if (SHOTS) await res.screenshot({ path: join(SHOTS, "5-pase-trabajador.png"), fullPage: true });
  ok("crea pase de trabajador con foto y horario");

  const otroDia = (hoyIso % 7) + 1;
  await paseTrabajador(res, "Maria Otro Dia", [otroDia], foto);
  const qrOtro = await guardarQr(res, "otrodia");
  ok(`crea pase de trabajador solo para ${NOMBRES_DIA[otroDia - 1]}`);

  const ctxG = await browser.newContext({ ...tableta, permissions: [] });
  const caseta = await entrar(ctxG, "Guardia");

  await caseta.getByTestId("foto-qr").setInputFiles(qrHoy);
  const v = caseta.getByTestId("veredicto");
  await v.waitFor();
  assert.match(await v.innerText(), /ADELANTE/);
  const img = caseta.getByTestId("foto-trabajador");
  await img.waitFor();
  await caseta.waitForFunction(() => document.querySelector('[data-testid="foto-trabajador"]')?.naturalWidth > 0);
  if (SHOTS) await caseta.screenshot({ path: join(SHOTS, "6-caseta-trabajador.png") });
  await v.click();
  ok("caseta: trabajador en su día → ADELANTE y ve su foto");

  await caseta.getByTestId("foto-qr").setInputFiles(qrOtro);
  await v.waitFor();
  assert.match(await v.innerText(), /hoy no le toca/);
  await v.click();
  ok("caseta: trabajador fuera de su día → NO PASA, hoy no le toca");

  // Un residente no ve la foto de un trabajador de otra casa
  const ctxR2 = await browser.newContext(movil);
  const res2 = await entrar(ctxR2, "casas 7 y 8");
  const idFoto = (await db.query("select id from pases where nombre_visitante = 'Jose Jardinero'")).rows[0].id;
  const r = await res2.request.get(`${BASE}/api/pases/${idFoto}/foto`);
  assert.equal(r.status(), 404);
  ok("otra casa no puede ver la foto del trabajador (404)");

  // Entrada manual
  await caseta.getByText("Registrar entrada sin QR").click();
  await caseta.getByLabel("Nombre o empresa").fill("Gas del Valle (pipa)");
  await caseta.getByLabel("Casa").selectOption({ label: "Casa 9" });
  await caseta.getByLabel("Placa").fill("abc123");
  await caseta.getByRole("button", { name: "Registrar entrada" }).click();
  await caseta.getByTestId("manual-resultado").filter({ hasText: "registrada" }).waitFor();
  await caseta.getByTestId("bitacora").getByText("Gas del Valle (pipa) (manual)").waitFor();
  ok("entrada manual registrada y visible en la bitácora en vivo");

  // Suscripción push de prueba para el residente de las casas 7 y 8 (endpoint local falso)
  const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
  await db.query(
    "insert into suscripciones_push (perfil_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)",
    ["00000000-0000-0000-0000-000000000078", "https://localhost:3999/push", ecdh.getPublicKey("base64url"), randomBytes(16).toString("base64url")],
  );

  // Pánico: cancelar dentro de los 10 segundos no envía nada
  await res.goto(`${BASE}/`);
  await res.getByTestId("panico").focus();
  await res.keyboard.press("Enter");
  await res.getByTestId("panico-cuenta").waitFor();
  await res.getByRole("button", { name: "Cancelar" }).click();
  await res.waitForTimeout(11000);
  assert.equal((await db.query("select count(*)::int c from alertas_panico")).rows[0].c, 0);
  ok("pánico cancelado en la cuenta regresiva → no se crea alerta");

  // Soltar antes de 3 segundos tampoco
  const b = await res.getByTestId("panico").boundingBox();
  await res.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await res.mouse.down(); await res.waitForTimeout(1200); await res.mouse.up();
  await res.waitForTimeout(500);
  assert.equal(await res.getByTestId("panico-cuenta").count(), 0);
  ok("soltar el botón antes de 3 segundos no inicia la alerta");

  // Mantener 3 segundos → cuenta → envío
  await res.mouse.down(); await res.waitForTimeout(3300); await res.mouse.up();
  await res.getByTestId("panico-cuenta").waitFor();
  if (SHOTS) await res.screenshot({ path: join(SHOTS, "7-panico-cuenta.png") });
  await res.getByTestId("panico-enviada").waitFor({ timeout: 15000 });
  const t0 = Date.now();
  assert.match(await res.getByTestId("panico-enviada").innerText(), /Alerta enviada/);
  ok("mantener 3 s → cuenta de 10 s → alerta enviada");

  await caseta.getByTestId("alarma-caseta").waitFor({ timeout: 10000 });
  const latencia = Date.now() - t0;
  assert.match(await caseta.getByTestId("alarma-caseta").innerText(), /CASA 23/);
  ok(`la caseta muestra la alarma sin recargar (${(latencia / 1000).toFixed(1)} s después de confirmar el envío)`);

  await res2.goto(`${BASE}/`);
  await res2.getByTestId("alerta-vecinos").waitFor();
  assert.match(await res2.getByTestId("alerta-vecinos").innerText(), /casa 23/);
  ok("otro vecino ve el aviso de alerta en su inicio");

  for (let i = 0; i < 20 && !recibidos.length; i++) await res.waitForTimeout(250);
  assert.equal(recibidos.length, 1);
  assert.equal(recibidos[0].headers["content-encoding"], "aes128gcm");
  assert.match(recibidos[0].headers.authorization ?? "", /^vapid t=/);
  ok(`el servidor envió el aviso push cifrado al vecino suscrito (${recibidos[0].bytes} bytes)`);

  await res.getByRole("button", { name: "Intruso" }).click();
  if (SHOTS) await res.screenshot({ path: join(SHOTS, "8-panico-enviada.png") });
  await caseta.getByTestId("alarma-caseta").getByText("Intruso").waitFor();
  if (SHOTS) await caseta.screenshot({ path: join(SHOTS, "9-caseta-alarma.png") });
  ok("el residente marca 'Intruso' y la caseta lo ve en vivo");

  await caseta.getByRole("button", { name: "Voy en camino" }).click();
  await caseta.getByTestId("alarma-caseta").getByText("va en camino").waitFor();
  await res2.getByTestId("alerta-vecinos").getByText("la caseta va en camino").waitFor({ timeout: 20000 });
  ok("'Voy en camino' de la caseta llega a los vecinos");

  await caseta.getByRole("button", { name: "Atendida" }).click();
  await caseta.getByTestId("alarma-caseta").waitFor({ state: "detached" });
  await res2.getByTestId("alerta-vecinos").waitFor({ state: "detached", timeout: 20000 });
  const cerrada = (await db.query("select estado, atendida_por from alertas_panico")).rows[0];
  assert.equal(cerrada.estado, "atendida");
  assert.equal(cerrada.atendida_por, "00000000-0000-0000-0000-0000000000c1");
  ok("la caseta cierra la alerta como atendida; desaparece para todos");

  // Falsa alarma marcada por quien la activó
  await res.goto(`${BASE}/`);
  await res.getByTestId("panico").focus();
  await res.keyboard.press("Enter");
  await res.getByTestId("panico-enviada").waitFor({ timeout: 15000 });
  await caseta.getByTestId("alarma-caseta").waitFor({ timeout: 10000 });
  await res.getByRole("button", { name: /Fue un error/ }).click();
  await caseta.getByTestId("alarma-caseta").waitFor({ state: "detached", timeout: 10000 });
  const estados = (await db.query("select estado from alertas_panico order by created_at")).rows.map((x) => x.estado);
  assert.deepEqual(estados, ["atendida", "falsa"]);
  ok("'Fue un error' cierra la alerta como falsa y la caseta deja de sonar");

  console.log(`\nTodas las pruebas pasaron (${n}).`);
} catch (e) {
  console.error("\n✕ FALLA:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  receptor.close();
  await db.end();
}
