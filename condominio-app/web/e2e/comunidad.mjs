// Prueba de extremo a extremo de avisos y reservas.
// Requiere la app con DEV_LOGIN=1 y NODE_EXTRA_CA_CERTS=$PUSH_CERT, y la base local recién reiniciada.
//   BASE=http://localhost:3100 DATABASE_URL=... PUSH_CERT=... PUSH_KEY=... node e2e/comunidad.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const pg = require("pg");
import { createServer } from "node:https";
import { createECDH, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const BASE = process.env.BASE ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS;
let n = 0;
const ok = (m) => console.log(`✓ ${++n}. ${m}`);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

const recibidos = [];
const receptor = createServer({ cert: readFileSync(process.env.PUSH_CERT), key: readFileSync(process.env.PUSH_KEY) }, (req, res) => {
  req.on("data", () => {});
  req.on("end", () => { recibidos.push(req.headers); res.writeHead(201).end(); });
}).listen(3999);

const browser = await chromium.launch();
const movil = { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 };
async function entrar(nombre, vista = movil) {
  const ctx = await browser.newContext(vista);
  const p = await ctx.newPage();
  p.on("dialog", (d) => d.accept());
  await p.goto(`${BASE}/entrar`);
  await p.getByRole("button", { name: new RegExp(nombre) }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/entrar"));
  return p;
}
const resultado = (s) => s.getByTestId("resultado");
const shot = async (p, f) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, f), fullPage: true }); };
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
const dia = (k) => { const [a, m, d] = hoy.split("-").map(Number); return new Date(Date.UTC(a, m - 1, d + k)).toISOString().slice(0, 10); };

try {
  const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
  await db.query("insert into suscripciones_push (perfil_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)",
    ["00000000-0000-0000-0000-000000000023", "https://localhost:3999/push", ecdh.getPublicKey("base64url"), randomBytes(16).toString("base64url")]);

  // ---------------------------------------------------------------- avisos
  const r23 = await entrar("casa 23");
  await r23.getByTestId("ir-avisos").click();
  await r23.getByText("Aún no hay avisos").waitFor();
  assert.equal(await r23.getByText("Publicar un aviso").count(), 0);
  ok("un residente ve los avisos pero no puede publicar");

  const com = await entrar("Comité de prueba");
  await com.goto(`${BASE}/avisos`);
  await com.getByText("Publicar un aviso").click();
  const pub = com.getByTestId("publicar");
  await pub.getByLabel("Título").fill("Corte de agua el jueves");
  await pub.getByLabel("Aviso", { exact: true }).fill("La pipa llega a las 9:00.\nGuarden agua desde el miércoles.");
  await pub.getByLabel(/Importante/).check();
  await pub.getByRole("button", { name: "Publicar" }).click();
  await com.waitForURL(/\/avisos\/[0-9a-f-]{36}$/);
  await com.getByTestId("lecturas").getByText(/Leído en 0 de \d+ casas/).waitFor();
  for (let i = 0; i < 20 && !recibidos.length; i++) await com.waitForTimeout(250);
  assert.equal(recibidos.length, 1);
  assert.equal(recibidos[0]["content-encoding"], "aes128gcm");
  ok("el comité publica un aviso importante; llega una notificación cifrada al vecino suscrito");

  await r23.goto(`${BASE}/`);
  await r23.getByTestId("aviso-importante").getByText("Corte de agua el jueves").waitFor();
  assert.equal(await r23.getByTestId("ir-avisos").locator(".badge").innerText(), "1");
  await shot(r23, "c1-inicio-aviso.png");
  await r23.getByTestId("aviso-importante").click();
  await r23.getByText("Guarden agua desde el miércoles.").waitFor();
  await r23.goto(`${BASE}/`);
  assert.equal(await r23.getByTestId("aviso-importante").count(), 0);
  ok("el inicio del vecino muestra el aviso importante; al abrirlo deja de aparecer");

  await com.reload();
  const lect = await com.getByTestId("lecturas").innerText();
  assert.match(lect, /Leído en 1 de 3 casas/);
  assert.match(lect, /Sin leer: casas 7, 8/);
  ok("el comité ve «Leído en 1 de 3 casas» y cuáles faltan (7 y 8)");

  // ---------------------------------------------------------------- reservas
  const adm = await entrar("Admin de prueba");
  await adm.goto(`${BASE}/reservas`);
  await adm.getByText("aún no ha dado de alta áreas").waitFor();
  await adm.getByRole("link", { name: "Áreas" }).click();
  const nueva = adm.getByTestId("nueva-area");
  await nueva.getByLabel("Nombre").fill("Salón");
  await nueva.getByLabel("Abre").fill("10:00");
  await nueva.getByLabel("Cierra").fill("22:00");
  await nueva.getByLabel("Máximo de horas").fill("5");
  await nueva.getByLabel(/Reglas/).fill("Entregar limpio. Música hasta las 22:00.");
  await nueva.getByRole("button", { name: "Crear área" }).click();
  await resultado(nueva).filter({ hasText: "Área creada" }).waitFor();
  await nueva.getByLabel("Nombre").fill("Asador");
  await nueva.getByLabel("Cierra").fill("20:00");
  await nueva.getByLabel(/aprueba cada reserva/).check();
  await nueva.getByRole("button", { name: "Crear área" }).click();
  await resultado(nueva).filter({ hasText: "Área creada" }).waitFor();
  await nueva.getByLabel("Nombre").fill("Salón");
  await nueva.getByRole("button", { name: "Crear área" }).click();
  await resultado(nueva).filter({ hasText: "Ya existe" }).waitFor();
  ok("la administración crea Salón y Asador (con aprobación); no deja repetir nombre");

  const salon = (await db.query("select id from areas_comunes where nombre='Salón'")).rows[0].id;
  const asador = (await db.query("select id from areas_comunes where nombre='Asador'")).rows[0].id;

  await r23.goto(`${BASE}/reservas?area=${salon}&dia=${dia(2)}`);
  await r23.getByTestId("agenda").getByText("10:00 – 22:00").waitFor();
  const f = r23.getByTestId("reservar");
  await f.getByLabel("De").selectOption("16:00");
  assert.equal(await f.getByLabel("A", { exact: true }).locator("option").last().innerText(), "22:00");
  await f.getByLabel("A", { exact: true }).selectOption("20:00");
  await f.getByLabel(/Para qué/).fill("Cumpleaños, unos 20 invitados");
  await f.getByRole("button", { name: "Reservar" }).click();
  await r23.getByTestId("agenda").getByText("Tu reserva").waitFor();
  await r23.getByTestId("agenda").getByText("20:00 – 22:00").waitFor();
  await shot(r23, "c2-reservas.png");
  ok("la casa 23 reserva el salón de 16:00 a 20:00; la agenda muestra lo libre antes y después");

  const r78 = await entrar("casas 7 y 8");
  await r78.goto(`${BASE}/reservas?area=${salon}&dia=${dia(2)}`);
  await r78.getByTestId("agenda").getByText("Ocupado").waitFor();
  assert.equal(await r78.getByTestId("agenda").getByText("Casa 23").count(), 0);
  const g = r78.getByTestId("reservar");
  await g.getByLabel("De").selectOption("18:00");
  await g.getByLabel("A", { exact: true }).selectOption("21:00");
  await g.getByRole("button", { name: "Reservar" }).click();
  await resultado(g).filter({ hasText: "Ese horario ya está ocupado" }).waitFor();
  assert.equal(await g.getByLabel("De").inputValue(), "18:00");
  ok("otra casa ve «Ocupado» sin saber quién; si se encima, «Ese horario ya está ocupado» y conserva lo elegido");

  await g.getByLabel("De").selectOption("10:00");
  await g.getByLabel("A", { exact: true }).selectOption("16:00");
  await g.getByRole("button", { name: "Reservar" }).click();
  await resultado(g).filter({ hasText: "Máximo 5 horas" }).waitFor();
  ok("más de 5 horas se rechaza con la regla del área");

  // Asador con aprobación
  await r78.goto(`${BASE}/reservas?area=${asador}&dia=${dia(3)}`);
  await r78.getByText("La administración aprueba cada reserva").waitFor();
  const h = r78.getByTestId("reservar");
  await h.getByLabel("Casa").selectOption({ label: "Casa 8" });
  await h.getByLabel("De").selectOption("13:00");
  await h.getByLabel("A", { exact: true }).selectOption("16:00");
  await h.getByRole("button", { name: "Pedir reserva" }).click();
  await resultado(h).filter({ hasText: "mientras la administración la aprueba" }).waitFor();
  await r78.getByTestId("mis-reservas").getByText("Por aprobar").waitFor();
  ok("en el asador la reserva queda «por aprobar»");

  await adm.goto(`${BASE}/reservas`);
  const pa = adm.getByTestId("reservas-por-aprobar");
  await pa.getByText("Asador · Casa 8").waitFor();
  await pa.getByRole("button", { name: "Rechazar" }).click();
  await resultado(pa).filter({ hasText: "motivo" }).waitFor();
  await pa.getByPlaceholder("Motivo del rechazo").fill("Ese día hay fumigación");
  await pa.getByRole("button", { name: "Rechazar" }).click();
  await pa.waitFor({ state: "detached" });
  await r78.reload();
  await r78.getByText("Motivo: Ese día hay fumigación").waitFor();
  ok("la administración rechaza con motivo y el vecino lo lee");

  // Cancelar libera el horario
  await r23.goto(`${BASE}/reservas?area=${salon}&dia=${dia(2)}`);
  await r23.getByTestId("mis-reservas").getByRole("button", { name: "Cancelar reserva" }).click();
  await r23.getByTestId("agenda").getByText("10:00 – 22:00").waitFor();
  ok("la casa 23 cancela y el día queda libre otra vez");

  // Caseta ve las reservas de hoy con la nota
  const hoyIni = (await db.query(`select to_char(now() at time zone 'America/Mexico_City' + interval '1 hour', 'HH24:00') h`)).rows[0].h;
  // la crea la administración (salta el horario del área, como un evento del condominio)
  await db.query("begin");
  await db.query("select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', true)");
  await db.query(
    `insert into reservas (area_id, unidad_id, reservada_por, inicio, fin, nota)
     select $1, u.id, '00000000-0000-0000-0000-0000000000ad', now() + interval '1 hour', now() + interval '2 hours', 'Posada de la casa 23'
     from unidades u where u.numero = '23'`, [salon]);
  await db.query("commit");
  const caseta = await entrar("Guardia de prueba", { viewport: { width: 1180, height: 820 } });
  await caseta.getByTestId("reservas-hoy").getByText("Posada de la casa 23").waitFor();
  assert.match(await caseta.getByTestId("reservas-hoy").innerText(), /Salón · .* · Casa 23/);
  ok(`la caseta ve las reservas de hoy con casa y nota (desde ~${hoyIni})`);

  // Bloqueo a morosos
  await adm.goto(`${BASE}/reservas/areas`);
  await adm.getByTestId("area-Salón").locator("summary").click();
  await adm.getByTestId("area-Salón").getByLabel(/al corriente/).check();
  await adm.getByTestId("area-Salón").getByRole("button", { name: "Guardar cambios" }).click();
  await resultado(adm.getByTestId("area-Salón")).filter({ hasText: "Área actualizada" }).waitFor();
  await db.query(`insert into cargos (unidad_id, tipo, concepto, monto_centavos, vence_el)
                  select id, 'ordinaria', 'Cuota vieja', 150000, current_date - 20 from unidades where numero = '7'`);
  await r78.goto(`${BASE}/reservas?area=${salon}&dia=${dia(4)}`);
  const m = r78.getByTestId("reservar");
  await m.getByLabel("Casa").selectOption({ label: "Casa 7" });
  await m.getByRole("button", { name: "Reservar" }).click();
  await resultado(m).filter({ hasText: "pagos vencidos" }).waitFor();
  await m.getByLabel("Casa").selectOption({ label: "Casa 8" });
  await m.getByRole("button", { name: "Reservar" }).click();
  await resultado(m).filter({ hasText: "Reservado" }).waitFor();
  ok("con «solo casas al corriente», la casa 7 (con adeudo) no reserva y la 8 sí");

  console.log(`\nTodas las pruebas pasaron (${n}).`);
} finally {
  await browser.close();
  receptor.close();
  await db.end();
}
