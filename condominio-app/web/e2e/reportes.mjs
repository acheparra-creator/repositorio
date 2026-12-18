// Prueba de extremo a extremo de reportes con foto y de la familia de cada casa.
// Requiere la app con DEV_LOGIN=1 y NODE_EXTRA_CA_CERTS=$PUSH_CERT, y la base local recién reiniciada.
//   BASE=http://localhost:3100 DATABASE_URL=... PUSH_CERT=... PUSH_KEY=... node e2e/reportes.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const pg = require("pg");
import { createServer } from "node:https";
import { createECDH, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
import { join } from "node:path";
import assert from "node:assert/strict";

const BASE = process.env.BASE ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS;
let n = 0;
const ok = (m) => console.log(`✓ ${++n}. ${m}`);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

const ID = { admin: "00000000-0000-0000-0000-0000000000ad", r23: "00000000-0000-0000-0000-000000000023" };
const recibidos = [];
const receptor = createServer({ cert: readFileSync(process.env.PUSH_CERT), key: readFileSync(process.env.PUSH_KEY) }, (req, res) => {
  req.on("data", () => {});
  req.on("end", () => { recibidos.push(req.url); res.writeHead(201).end(); });
}).listen(3999);
async function esperarPush(ruta, cuantos) {
  for (let i = 0; i < 50 && recibidos.filter((u) => u === ruta).length < cuantos; i++) await new Promise((r) => setTimeout(r, 200));
  return recibidos.filter((u) => u === ruta).length;
}

// PNG de un color, sin dependencias: suficiente para que el navegador lo lea y lo reduzca.
function png(ancho, alto, [r, g, b]) {
  const fila = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: ancho }, () => [r, g, b]).flat())]);
  const crudo = Buffer.concat(Array.from({ length: alto }, () => fila));
  const trozo = (tipo, datos) => {
    const t = Buffer.concat([Buffer.from(tipo), datos]);
    const largo = Buffer.alloc(4); largo.writeUInt32BE(datos.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc32(t));
    return Buffer.concat([largo, t, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(ancho, 0); ihdr.writeUInt32BE(alto, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo("IHDR", ihdr), trozo("IDAT", deflateSync(crudo)), trozo("IEND", Buffer.alloc(0))]);
}
const foto = (nombre, color) => ({ name: nombre, mimeType: "image/png", buffer: png(1600, 1200, color) });

const browser = await chromium.launch();
const movil = { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 };
async function entrar(nombre) {
  const ctx = await browser.newContext(movil);
  const p = await ctx.newPage();
  p.on("dialog", (d) => d.accept());
  await p.goto(`${BASE}/entrar`);
  await p.getByRole("button", { name: new RegExp(nombre) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/entrar"));
  if (nombre.startsWith("Guardia")) await p.getByTestId("activar-sonido").click(); // empezar turno
  return p;
}
const resultado = (s) => s.getByTestId("resultado");
const shot = async (p, f) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, f), fullPage: true }); };

try {
  for (const [perfil, ruta] of [[ID.admin, "/push-admin"], [ID.r23, "/push-23"]]) {
    const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
    await db.query("insert into suscripciones_push (perfil_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)",
      [perfil, `https://localhost:3999${ruta}`, ecdh.getPublicKey("base64url"), randomBytes(16).toString("base64url")]);
  }

  // ---------------------------------------------------------------- reportes
  const r23 = await entrar("casa 23");
  await r23.getByTestId("ir-reportes").click();
  await r23.getByRole("link", { name: "Reportar algo" }).click();
  await r23.getByTestId("fotos-input").setInputFiles([foto("a.png", [200, 40, 40]), foto("b.png", [40, 40, 200]), foto("c.png", [40, 160, 40]), foto("d.png", [0, 0, 0])]);
  await r23.getByTestId("error").getByText("Máximo 3 fotos").waitFor();
  ok("más de 3 fotos se rechaza en el teléfono");

  await r23.getByTestId("fotos-input").setInputFiles([foto("a.png", [200, 40, 40]), foto("b.png", [40, 40, 200])]);
  await r23.getByTestId("vistas").locator("img").nth(1).waitFor();
  await r23.getByLabel("¿De qué se trata?").selectOption("mantenimiento");
  await r23.getByLabel("Lugar exacto (opcional)").fill("Banqueta");
  await r23.getByLabel("Describe qué pasa").fill("Fuga de agua frente a la casa desde ayer");
  await shot(r23, "reporte-nuevo.png");
  await r23.getByRole("button", { name: "Enviar reporte" }).click();
  await r23.waitForURL(/\/reportes\/[0-9a-f-]{36}$/);
  const url = r23.url();
  const ticket = url.split("/").pop();
  const imgs = r23.getByTestId("fotos").locator("img");
  assert.equal(await imgs.count(), 2);
  await r23.waitForFunction(() => [...document.querySelectorAll('[data-testid="fotos"] img')].every((i) => i.complete && i.naturalWidth > 0));
  const { rows: fotos } = await db.query("select id, tipo, octet_length(datos) b from ticket_fotos where ticket_id = $1", [ticket]);
  assert.ok(fotos.every((f) => f.tipo === "image/jpeg" && f.b < 512 * 1024), JSON.stringify(fotos));
  ok(`reporte con 2 fotos, reducidas a JPEG en el teléfono (${fotos.map((f) => Math.round(f.b / 1024) + " KB").join(", ")})`);

  assert.equal(await esperarPush("/push-admin", 1), 1);
  assert.equal(recibidos.filter((u) => u === "/push-23").length, 0);
  ok("aviso al celular de la administración, no a quien reportó");

  const r78 = await entrar("casas 7 y 8");
  assert.equal((await r78.goto(url)).status(), 404);
  assert.equal((await r78.request.get(`${BASE}/api/fotos-reporte/${fotos[0].id}`)).status(), 404);
  const anon = await browser.newContext();
  assert.equal((await anon.request.get(`${BASE}/api/fotos-reporte/${fotos[0].id}`)).status(), 401);
  ok("otra casa no ve el reporte ni sus fotos; sin sesión, 401");

  const admin = await entrar("Admin");
  await admin.getByTestId("ir-reportes").getByText("1 pendientes").waitFor();
  await admin.getByTestId("ir-reportes").click();
  await admin.getByTestId("reportes").getByText("Mantenimiento · Casa 23").click();
  await admin.getByText("Residente de prueba (casa 23)").waitFor();
  await admin.getByTestId("cambiar-estado").getByRole("button", { name: "En proceso" }).click();
  await admin.getByTestId("estado").getByText("En proceso").waitFor();
  await admin.getByLabel("Escribe un mensaje").fill("Mañana a las 10 va el plomero");
  await admin.getByRole("button", { name: "Enviar mensaje" }).click();
  await admin.getByTestId("mensajes").getByText("Mañana a las 10 va el plomero").waitFor();
  assert.equal(await admin.getByLabel("Escribe un mensaje").inputValue(), "");
  ok("la administración pone el reporte en proceso y responde; el campo se vacía");

  assert.ok(await esperarPush("/push-23", 2) >= 2);
  ok("quien reportó recibe aviso del cambio de estado y de la respuesta");

  await r23.reload();
  await r23.getByTestId("estado").getByText("En proceso").waitFor();
  const msj = r23.getByTestId("mensajes").locator("li").first();
  assert.match(await msj.innerText(), /^Administración/);
  await r23.getByLabel("Escribe un mensaje").fill("Gracias, ahí estaré");
  await r23.getByRole("button", { name: "Enviar mensaje" }).click();
  await r23.getByTestId("mensajes").getByText("Gracias, ahí estaré").waitFor();
  assert.ok(await esperarPush("/push-admin", 2) >= 2);
  await shot(r23, "reporte-detalle.png");
  ok("el residente ve la respuesta firmada como Administración y contesta; avisa al staff");

  await admin.reload();
  await admin.getByTestId("cambiar-estado").getByRole("button", { name: "Cerrado" }).click();
  await admin.getByTestId("estado").getByText("Cerrado").waitFor();
  await r23.reload();
  await r23.getByText("Reporte cerrado.").waitFor();
  assert.equal(await r23.getByTestId("responder").count(), 0);
  ok("al cerrarlo ya no se puede contestar");

  const guardia = await entrar("Guardia");
  await guardia.getByTestId("caseta-reportar").click();
  await guardia.getByLabel("¿En qué parte?").fill("Portón de salida");
  await guardia.getByLabel("¿De qué se trata?").selectOption("seguridad");
  await guardia.getByLabel("Describe qué pasa").fill("El portón no cierra solo");
  await guardia.getByRole("button", { name: "Enviar reporte" }).click();
  await guardia.waitForURL(/\/reportes\/[0-9a-f-]{36}$/);
  await admin.goto(`${BASE}/reportes`);
  await admin.getByTestId("reportes").getByText("Seguridad · Portón de salida").waitFor();
  await shot(admin, "reportes-admin.png");
  ok("la caseta reporta un área común y la administración lo ve en pendientes");

  // ---------------------------------------------------------------- familia
  await r78.goto(`${BASE}/`);
  await r78.getByTestId("ir-mi-casa").click();
  await r78.getByRole("heading", { name: "Mi casa 7" }).waitFor();
  const alta = r78.getByTestId("alta-familiar");
  await alta.getByLabel("Nombre completo").fill("Familiar de prueba");
  await alta.getByLabel("Correo (con él entra a la app)").fill("familiar@example.com");
  await alta.getByLabel("¿Quién es?").selectOption("familiar");
  await alta.getByRole("button", { name: "Dar de alta" }).click();
  await resultado(alta).getByText("Familiar de prueba quedó dado de alta").waitFor();
  assert.equal(await alta.getByLabel("Nombre completo").inputValue(), "");
  await alta.getByLabel("Nombre completo").fill("Encargado de prueba");
  await alta.getByLabel("¿Quién es?").selectOption("encargado");
  await alta.getByRole("button", { name: "Dar de alta" }).click();
  await resultado(alta).getByText("Encargado de prueba quedó dado de alta").waitFor();
  const miembros = r78.getByTestId("miembros");
  await miembros.getByText("Encargado de prueba").waitFor();
  assert.equal(await miembros.locator("li").count(), 3);
  ok("el titular da de alta a un familiar y a un encargado");

  const encargado = miembros.locator("li").filter({ hasText: "Encargado de prueba" });
  await encargado.getByRole("button", { name: "Quitar pases" }).click();
  await encargado.getByText("No puede crear pases", { exact: true }).waitFor();
  const { rows: [pp] } = await db.query(
    "select m.puede_generar_pases from membresias m join perfiles p on p.id = m.perfil_id where p.nombre = 'Encargado de prueba'");
  assert.equal(pp.puede_generar_pases, false);
  await shot(r78, "mi-casa.png");
  ok("el titular le quita al encargado el permiso de crear pases");

  const fam = await entrar("Familiar de prueba");
  await fam.getByTestId("ir-mi-casa").click();
  await fam.getByTestId("miembros").getByText("Encargado de prueba").waitFor();
  assert.equal(await fam.getByTestId("miembros").locator("li").count(), 3);
  assert.equal(await fam.getByTestId("alta-familiar").count(), 0);
  assert.equal(await fam.getByRole("button", { name: "Dar de baja" }).count(), 0);
  ok("el familiar entra, ve quién vive en su casa y no puede agregar ni quitar");

  await encargado.getByRole("button", { name: "Dar de baja" }).click();
  await encargado.waitFor({ state: "detached" });
  const { rows: [baja] } = await db.query("select activo from perfiles where nombre = 'Encargado de prueba'");
  assert.equal(baja.activo, false);
  ok("el titular da de baja al encargado y su cuenta queda inactiva");

  await r78.getByRole("link", { name: "Casa 8" }).click();
  await r78.getByRole("heading", { name: "Mi casa 8" }).waitFor();
  assert.equal(await r78.getByTestId("miembros").locator("li").count(), 1);
  ok("con dos casas, cada una tiene su propia lista");

  console.log(`\n${n} pasos OK`);
} catch (e) {
  console.error("FALLA:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  receptor.close();
  await db.end();
}
