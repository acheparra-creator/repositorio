// Prueba de lo necesario para publicar: instalable, cabeceras, aviso de privacidad, carga del padrón,
// bajas de la administración y el modo sin conexión en vivo (como en Vercel).
// Requiere la app con DEV_LOGIN=1 EVENTOS_EN_VIVO=0 AVISO_RESPONSABLE="Condominio de Prueba"
// AVISO_CONTACTO=contacto@example.com, y la base local recién reiniciada.
//   BASE=http://localhost:3100 DATABASE_URL=... node e2e/publicacion.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const pg = require("pg");
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const BASE = process.env.BASE ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS;
const AQUI = dirname(fileURLToPath(import.meta.url));
let n = 0;
const ok = (m) => console.log(`✓ ${++n}. ${m}`);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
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
const shot = async (p, f) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, f), fullPage: true }); };
const csv = (texto) => ({ name: "padron.csv", mimeType: "text/csv", buffer: Buffer.from(texto) });

try {
  const anon = await browser.newContext(movil);
  const pa = await anon.newPage();

  const m = await (await pa.request.get(`${BASE}/manifest.webmanifest`)).json();
  assert.equal(m.display, "standalone");
  for (const i of m.icons) assert.equal((await pa.request.get(`${BASE}${i.src}`)).status(), 200, i.src);
  const html = await (await pa.request.get(`${BASE}/entrar`)).text();
  assert.match(html, /rel="manifest"/);
  assert.match(html, /rel="apple-touch-icon"/);
  assert.match(html, /rel="icon"[^>]*icon\.png/);
  assert.match(html, /name="robots" content="noindex, nofollow"/);
  ok("instalable: manifiesto, íconos propios (también para iPhone) y fuera de buscadores");

  const h = (await pa.request.get(`${BASE}/entrar`)).headers();
  assert.equal(h["x-frame-options"], "DENY");
  assert.equal(h["x-content-type-options"], "nosniff");
  assert.match(h["strict-transport-security"], /max-age=\d+/);
  assert.match(h["permissions-policy"], /camera=\(self\)/);
  assert.equal(h["x-powered-by"], undefined);
  ok("cabeceras de seguridad en todas las páginas");

  await pa.goto(`${BASE}/entrar`);
  await pa.getByRole("link", { name: "Aviso de privacidad" }).click();
  await pa.getByRole("heading", { name: "Aviso de privacidad" }).waitFor();
  await pa.getByText("Condominio de Prueba es responsable").waitFor();
  await pa.getByRole("link", { name: "contacto@example.com" }).first().waitFor();
  await shot(pa, "privacidad.png");
  ok("aviso de privacidad sin entrar, con responsable y contacto de la configuración");

  // ---------------------------------------------------------------- padrón
  const admin = await entrar("Admin");
  await admin.goto(`${BASE}/admin`);
  await admin.getByTestId("ir-padron").click();
  await admin.getByTestId("padron-input").setInputFiles(csv("casa,nombre,correo,tipo\n1,Uno A,a@example.com,titular\n1,Uno B,b@example.com,titular\n99,Nadie,c@example.com,titular\n"));
  await admin.getByTestId("padron-errores").getByText("Casa 1: dos titulares").waitFor();
  await admin.getByTestId("padron-errores").getByText("la casa 99 no existe").waitFor();
  assert.equal(await admin.getByRole("button", { name: /Dar de alta a/ }).count(), 0);
  ok("un padrón con errores se explica línea por línea y no deja cargar");

  await admin.getByTestId("padron-input").setInputFiles(join(AQUI, "../scripts/padron-ejemplo.csv"));
  await admin.getByTestId("padron-lista").getByText("Dueña Ficticia Doce").waitFor();
  assert.equal(await admin.getByTestId("padron-lista").locator("li").count(), 5);
  assert.equal((await db.query("select count(*)::int n from perfiles where nombre ilike '%ficti%'")).rows[0].n, 0);
  await shot(admin, "padron-revision.png");
  await admin.getByRole("button", { name: "Dar de alta a 5 persona(s)" }).click();
  await admin.getByTestId("padron-resultado").getByText("5 persona(s) dadas de alta").waitFor();
  const { rows } = await db.query(
    `select p.nombre, string_agg(u.numero || ':' || m.tipo, ',' order by u.numero::int) casas from perfiles p
     left join membresias m on m.perfil_id = p.id left join unidades u on u.id = m.unidad_id
     where p.nombre ilike '%ficti%' group by p.nombre`);
  assert.equal(rows.find((r) => r.nombre === "Dueña Ficticia Doce").casas, "12:titular,13:titular");
  assert.equal(rows.length, 5);
  ok("revisión sin guardar nada; al confirmar se dan de alta 5 personas (una con dos casas)");

  await admin.getByTestId("padron-input").setInputFiles(join(AQUI, "../scripts/padron-ejemplo.csv"));
  await admin.getByTestId("padron-resultado").getByText("5 persona(s) ya estaban dadas de alta").waitFor();
  ok("subir el mismo archivo otra vez no duplica a nadie");

  // ---------------------------------------------------------------- bajas
  const uno = await entrar("Persona Ficticia Uno");
  await admin.goto(`${BASE}/admin`);
  const fila = admin.getByTestId("persona").filter({ hasText: "Persona Ficticia Uno" });
  await fila.getByRole("button", { name: "Dar de baja" }).click();
  await fila.getByText("Inactivo").waitFor();
  await uno.goto(`${BASE}/`);
  await uno.waitForURL(/\/entrar/);
  ok("la administración da de baja a alguien y su sesión abierta se corta");
  await fila.getByRole("button", { name: "Reactivar" }).click();
  await fila.getByText("1 (titular)").waitFor();
  ok("y lo puede reactivar con su casa");

  // ---------------------------------------------------------------- sin conexión en vivo
  assert.equal((await admin.request.get(`${BASE}/api/eventos`)).status(), 204);
  const r23 = await entrar("casa 23");
  const guardia = await entrar("Guardia");
  const b = await r23.getByTestId("panico").boundingBox();
  await r23.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await r23.mouse.down(); await r23.waitForTimeout(3300); await r23.mouse.up();
  await r23.getByTestId("panico-enviada").waitFor({ timeout: 15000 });
  const t0 = Date.now();
  await guardia.getByTestId("alarma-caseta").waitFor({ timeout: 10000 });
  assert.match(await guardia.getByTestId("alarma-caseta").innerText(), /CASA 23/);
  ok(`sin conexión en vivo (como en Vercel), la alarma llega a la caseta en ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  console.log(`\n${n} pasos OK`);
} catch (e) {
  console.error("FALLA:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  await db.end();
}
