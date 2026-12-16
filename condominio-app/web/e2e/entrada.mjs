// Prueba de la entrada real con código por correo, contra un Supabase Auth simulado.
// El servidor de la app debe correr con:
//   DEV_LOGIN=0 SUPABASE_URL=http://localhost:3998 SUPABASE_ANON_KEY=anon-prueba SUPABASE_SERVICE_ROLE_KEY=service-prueba
// y la base local recién reiniciada (scripts/db-reset.sh).
//   BASE=http://localhost:3100 DATABASE_URL=... node e2e/entrada.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const pg = require("pg");
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const BASE = process.env.BASE ?? "http://localhost:3100";
let n = 0;
const ok = (m) => console.log(`✓ ${++n}. ${m}`);

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

// --- Supabase Auth simulado: correos ficticios → ids de la base de prueba
const cuentas = {
  "residente23@prueba.test": "00000000-0000-0000-0000-000000000023",
  "caseta@prueba.test": "00000000-0000-0000-0000-0000000000c1",
  "admin@prueba.test": "00000000-0000-0000-0000-0000000000ad",
  "inactivo@prueba.test": "00000000-0000-0000-0000-000000000078",
};
const CODIGO = "482913";
const llamadas = { otp: [], verify: [], admin: [] };
const fake = createServer(async (req, res) => {
  let cuerpo = "";
  for await (const c of req) cuerpo += c;
  const j = cuerpo ? JSON.parse(cuerpo) : {};
  const responder = (status, data) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };
  const llave = req.headers.apikey;
  if (req.url === "/auth/v1/otp") {
    llamadas.otp.push({ ...j, llave });
    return responder(200, {});
  }
  if (req.url === "/auth/v1/verify") {
    llamadas.verify.push({ ...j, llave });
    const id = cuentas[j.email];
    if (id && j.token === CODIGO && j.type === "email")
      return responder(200, { access_token: "x", user: { id, email: j.email } });
    return responder(403, { error_code: "otp_expired", msg: "Token has expired or is invalid" });
  }
  if (req.url === "/auth/v1/admin/users") {
    llamadas.admin.push({ ...j, llave });
    if (cuentas[j.email]) return responder(422, { error_code: "email_exists", msg: "exists" });
    const id = randomUUID();
    await db.query("insert into auth.users (id) values ($1)", [id]);
    cuentas[j.email] = id;
    return responder(200, { id, email: j.email });
  }
  responder(404, {});
});
await new Promise((r) => fake.listen(3998, r));

const browser = await chromium.launch();
const movil = { viewport: { width: 390, height: 844 } };

async function pedirCodigo(p, email) {
  await p.goto(`${BASE}/entrar`);
  await p.getByLabel("Tu correo").fill(email);
  await p.getByRole("button", { name: "Mandarme un código" }).click();
}
async function escribirCodigo(p, codigo) {
  await p.getByLabel("Código de 6 dígitos").fill(codigo);
  await p.getByRole("button", { name: "Entrar", exact: true }).click();
}
const mensaje = (p) => p.getByTestId("mensaje-entrada");

try {
  // 0. La cuenta de casas 7 y 8 queda inactiva para probar el rechazo
  await db.query("update perfiles set activo = false where id = $1", [cuentas["inactivo@prueba.test"]]);

  const ctx = await browser.newContext(movil);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/entrar`);
  assert.equal(await p.getByText("Modo de prueba").count(), 0);
  await p.getByLabel("Tu correo").waitFor();
  ok("sin DEV_LOGIN, /entrar pide correo y no muestra usuarios de prueba");

  await pedirCodigo(p, "  Residente23@Prueba.test ");
  await p.getByLabel("Código de 6 dígitos").waitFor();
  assert.match(await mensaje(p).innerText(), /te llegó un código/);
  const otp = llamadas.otp.at(-1);
  assert.equal(otp.email, "residente23@prueba.test");
  assert.equal(otp.create_user, false);
  assert.equal(otp.llave, "anon-prueba");
  ok("pide el código a Supabase con el correo normalizado, sin crear cuentas nuevas y con la llave pública");

  await escribirCodigo(p, "111111");
  await mensaje(p).filter({ hasText: "Código incorrecto o vencido" }).waitFor();
  ok("código equivocado: lo rechaza y sigue en el paso del código");

  await escribirCodigo(p, "482 913");
  await p.waitForURL(`${BASE}/`);
  await p.getByText("Residente de prueba (casa 23)").first().waitFor();
  const cookie = (await ctx.cookies()).find((c) => c.name === "sesion");
  assert.ok(cookie?.httpOnly);
  ok("código correcto (aunque traiga espacio): entra a su inicio con cookie httpOnly");

  // Correo no registrado: misma respuesta que uno registrado (no revela quién tiene cuenta)
  const p2 = await (await browser.newContext(movil)).newPage();
  await pedirCodigo(p2, "nadie@prueba.test");
  assert.match(await mensaje(p2).innerText(), /Si tu correo está registrado/);
  ok("un correo no registrado recibe la misma respuesta (no revela quién tiene cuenta)");

  // Guardia → caseta
  const pg1 = await (await browser.newContext(movil)).newPage();
  await pedirCodigo(pg1, "caseta@prueba.test");
  await escribirCodigo(pg1, CODIGO);
  await pg1.waitForURL(`${BASE}/caseta`);
  ok("la cuenta de caseta entra directo a /caseta");

  // Cuenta inactiva
  const pi = await (await browser.newContext(movil)).newPage();
  await pedirCodigo(pi, "inactivo@prueba.test");
  await escribirCodigo(pi, CODIGO);
  await mensaje(pi).filter({ hasText: "no está activa" }).waitFor();
  assert.ok(!(await pi.context().cookies()).some((c) => c.name === "sesion"));
  ok("cuenta dada de baja: el código es válido pero no entra ni recibe sesión");

  // Freno a adivinar: 5 equivocados bloquean incluso el correcto, sin consultar a Supabase
  const pf = await (await browser.newContext(movil)).newPage();
  await pedirCodigo(pf, "admin@prueba.test");
  for (let i = 0; i < 5; i++) {
    const v = llamadas.verify.length;
    await escribirCodigo(pf, String(100000 + i));
    await pf.waitForFunction(() => !document.querySelector("button[value=verificar]")?.disabled);
    await mensaje(pf).filter({ hasText: "Código incorrecto" }).waitFor();
    assert.equal(llamadas.verify.length, v + 1);
  }
  const antes = llamadas.verify.length;
  await escribirCodigo(pf, CODIGO);
  await mensaje(pf).filter({ hasText: "Demasiados intentos" }).waitFor();
  assert.equal(llamadas.verify.length, antes);
  ok("tras 5 códigos equivocados bloquea 15 min, aun con el código correcto, y ya no consulta a Supabase");

  // Freno a mandar correos: 3 por persona cada 15 min
  const pe = await (await browser.newContext(movil)).newPage();
  for (let i = 0; i < 3; i++) {
    await pedirCodigo(pe, "spam@prueba.test");
    await pe.getByLabel("Código de 6 dígitos").waitFor();
  }
  const otpAntes = llamadas.otp.length;
  await pedirCodigo(pe, "spam@prueba.test");
  await mensaje(pe).filter({ hasText: "Espera 15 minutos" }).waitFor();
  assert.equal(llamadas.otp.length, otpAntes);
  ok("el cuarto correo en 15 min se niega sin llamar a Supabase");

  const crudo = await db.query("select count(*)::int n from intentos_entrada where email_hash like '%@%'");
  assert.equal(crudo.rows[0].n, 0);
  ok("la tabla de intentos guarda solo huellas, nunca correos");

  // Alta de una persona nueva por la administración → entra con su correo
  await db.query("delete from intentos_entrada where tipo = 'codigo'");
  const pa = await (await browser.newContext(movil)).newPage();
  await pedirCodigo(pa, "admin@prueba.test");
  await escribirCodigo(pa, CODIGO);
  await pa.waitForURL(`${BASE}/`);
  await pa.goto(`${BASE}/admin`);
  await pa.getByLabel("Nombre completo").fill("Vecina Nueva de Prueba");
  await pa.getByLabel("Correo").fill("Nueva@Prueba.test");
  await pa.locator("#unidad").selectOption({ label: "Casa 40" });
  await pa.getByRole("button", { name: "Dar de alta" }).click();
  await pa.getByTestId("resultado-alta").filter({ hasText: "Ya puede entrar con su correo" }).waitFor();
  const alta = llamadas.admin.at(-1);
  assert.equal(alta.llave, "service-prueba");
  assert.equal(alta.email_confirm, true);
  assert.equal(alta.email, "nueva@prueba.test");
  ok("la administración da de alta con la llave de servicio, sin mandar invitación");

  await pa.getByLabel("Nombre completo").fill("Repetida");
  await pa.getByLabel("Correo").fill("nueva@prueba.test");
  await pa.locator("#unidad").selectOption({ label: "Casa 41" });
  await pa.getByRole("button", { name: "Dar de alta" }).click();
  await pa.getByTestId("resultado-alta").filter({ hasText: "Ese correo ya tiene cuenta" }).waitFor();
  ok("un correo repetido se rechaza con mensaje claro");

  const pn = await (await browser.newContext(movil)).newPage();
  await pedirCodigo(pn, "nueva@prueba.test");
  await escribirCodigo(pn, CODIGO);
  await pn.waitForURL(`${BASE}/`);
  await pn.getByText("Vecina Nueva de Prueba").first().waitFor();
  await pn.getByText("Casa 40").first().waitFor();
  ok("la persona nueva entra con su código y ve su casa");

  console.log(`\nTodas las pruebas pasaron (${n}).`);
} finally {
  await browser.close();
  fake.close();
  await db.end();
}
