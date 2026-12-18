// Prueba de extremo a extremo de pagos: ajustes, cuotas, comprobantes, revisión, cargos, gastos y reportes.
// Requiere la app corriendo con DEV_LOGIN=1 y la base local recién reiniciada (scripts/db-reset.sh).
//   BASE=http://localhost:3100 DATABASE_URL=... node e2e/pagos.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const pg = require("pg");
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const BASE = process.env.BASE ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS;
const tmp = mkdtempSync(join(tmpdir(), "pagos-"));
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
const resultado = (scope) => scope.getByTestId("resultado");
async function shot(p, nombre) { if (SHOTS) await p.screenshot({ path: join(SHOTS, nombre), fullPage: true }); }

try {
  // Archivos de prueba: una captura "de banco" grande (se reduce en el teléfono), un PDF y un falso PDF
  const gen = await browser.newPage();
  const png = await gen.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 2400; c.height = 3200;
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#000"; x.font = "120px sans-serif"; x.fillText("SPEI $2,000.00", 200, 600);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i % 360},70%,50%)`; x.fillRect(Math.random() * 2400, Math.random() * 3200, 30, 30); }
    return c.toDataURL("image/png").split(",")[1];
  });
  await gen.close();
  const capturaPng = join(tmp, "captura.png");
  writeFileSync(capturaPng, Buffer.from(png, "base64"));
  const facturaPdf = join(tmp, "factura.pdf");
  writeFileSync(facturaPdf, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
  const falsoPdf = join(tmp, "virus.pdf");
  writeFileSync(falsoPdf, "<script>alert(1)</script>");

  // 1. Ajustes
  const adm = await entrar("Admin de prueba");
  await adm.goto(`${BASE}/finanzas/cargos`);
  await adm.getByText("Primero define el monto en Ajustes").waitFor();
  await adm.goto(`${BASE}/finanzas/ajustes`);
  await adm.getByLabel("Cuota mensual por casa").fill("1,500");
  await adm.getByLabel("CLABE (18 dígitos)").fill("1234");
  await adm.getByRole("button", { name: "Guardar" }).click();
  await resultado(adm).filter({ hasText: "18 dígitos" }).waitFor();
  await adm.getByLabel("Banco").fill("Banco de prueba");
  await adm.getByLabel("CLABE (18 dígitos)").fill("000 000 000000000000");
  await adm.getByLabel("A nombre de").fill("Condominio de prueba A.C.");
  await adm.getByRole("button", { name: "Guardar" }).click();
  await resultado(adm).filter({ hasText: "Ajustes guardados" }).waitFor();
  assert.equal((await db.query("select cuota_centavos from ajustes")).rows[0].cuota_centavos, "150000");
  ok("ajustes: rechaza CLABE incompleta; guarda cuota de $1,500 escrita con coma");

  // 2. Emitir diciembre; repetir no duplica
  await adm.goto(`${BASE}/finanzas/cargos`);
  const emitir = adm.getByTestId("emitir");
  await emitir.getByLabel("Mes").fill("2026-12");
  await emitir.getByRole("button", { name: "Emitir cuotas" }).click();
  await resultado(emitir).filter({ hasText: "Se emitieron 61 cuotas" }).waitFor();
  await emitir.getByRole("button", { name: "Emitir cuotas" }).click();
  await resultado(emitir).filter({ hasText: "ya estaba emitido" }).waitFor();
  assert.equal((await db.query("select count(*)::int n from cargos")).rows[0].n, 61);
  ok("emite 61 cuotas de diciembre; emitir otra vez no duplica");

  // 3. Residente ve adeudo y datos para transferir
  const r23 = await entrar("casa 23");
  await r23.getByTestId("resumen-cuenta").filter({ hasText: "Debes $1,500.00" }).waitFor();
  await r23.getByTestId("resumen-cuenta").click();
  await r23.getByTestId("saldo").filter({ hasText: "Debes $1,500.00" }).waitFor();
  assert.equal(await r23.getByTestId("clabe").innerText(), "000000000000000000");
  await r23.getByTestId("cargos").getByText("Vencido").waitFor();   // venció el 10 de diciembre
  await shot(r23, "p1-estado-de-cuenta.png");
  ok("el residente ve «Debes $1,500.00», la CLABE y su cuota marcada como vencida");

  // 4. Archivo falso rechazado por el servidor
  await r23.getByRole("link", { name: "Avisar que ya pagué" }).click();
  await r23.getByLabel("Monto pagado").fill("2000");
  await r23.getByTestId("comprobante-input").setInputFiles(falsoPdf);
  await r23.getByRole("button", { name: "Enviar comprobante" }).click();
  await r23.getByTestId("error").filter({ hasText: "Solo se aceptan fotos" }).waitFor();
  ok("un archivo que dice ser PDF pero no lo es se rechaza en el servidor");

  // 5. Comprobante real: la foto se reduce antes de subir
  await r23.getByTestId("comprobante-input").setInputFiles(capturaPng);
  await r23.getByAltText("Vista del comprobante").waitFor();
  await r23.getByLabel("Folio o clave de rastreo (opcional)").fill("SPEI 778899");
  await r23.getByRole("button", { name: "Enviar comprobante" }).click();
  await r23.getByTestId("resultado-pago").waitFor();
  const subido = (await db.query("select id, estado, comprobante_tipo, octet_length(comprobante) bytes, monto_centavos from pagos")).rows[0];
  assert.equal(subido.estado, "pendiente");
  assert.equal(subido.comprobante_tipo, "image/jpeg");
  assert.ok(subido.bytes < 600_000, `pesa ${subido.bytes}`);
  assert.equal(subido.monto_centavos, "200000");
  ok(`comprobante enviado en revisión; la captura de 2400×3200 llegó como JPEG de ${Math.round(subido.bytes / 1024)} KB`);

  await r23.goto(`${BASE}/cuenta`);
  await r23.getByTestId("pagos").getByText("En revisión").waitFor();
  await r23.getByTestId("saldo").filter({ hasText: "Debes $1,500.00" }).waitFor();
  ok("mientras está en revisión no cambia el saldo");

  // 6. Otra casa no puede ver ese comprobante
  const r78 = await entrar("casas 7 y 8");
  const ajeno = await r78.request.get(`${BASE}/api/pagos/${subido.id}/comprobante`);
  assert.equal(ajeno.status(), 404);
  const propio = await r23.request.get(`${BASE}/api/pagos/${subido.id}/comprobante`);
  assert.equal(propio.status(), 200);
  assert.equal(propio.headers()["content-type"], "image/jpeg");
  ok("otra casa recibe 404 al pedir el comprobante; la propia casa sí lo ve");

  // 7. Admin revisa: rechazo exige motivo; aprobar aplica
  await adm.goto(`${BASE}/finanzas`);
  const tarjeta = adm.getByTestId("pago-23");
  await tarjeta.getByText("$2,000.00").waitFor();
  const ver = await adm.request.get(`${BASE}/api/pagos/${subido.id}/comprobante`);
  assert.equal(ver.status(), 200);
  await tarjeta.getByRole("button", { name: "Rechazar" }).click();
  await resultado(tarjeta).filter({ hasText: "motivo" }).waitFor();
  await shot(adm, "p2-por-revisar.png");
  await tarjeta.getByRole("button", { name: "Aprobar" }).click();
  await adm.getByTestId("por-revisar").waitFor({ state: "detached" });
  ok("la administración ve el comprobante; rechazar sin motivo no procede; aprobar lo saca de la lista");

  await r23.goto(`${BASE}/cuenta`);
  await r23.getByTestId("saldo").filter({ hasText: "A tu favor $500.00" }).waitFor();
  await r23.getByTestId("cargos").getByText("Pagado").waitFor();
  await r23.getByTestId("pagos").getByText("Aprobado").waitFor();
  ok("aprobado: diciembre pagado y $500 a favor");

  // 8. Enero: el saldo a favor se aplica solo
  await adm.goto(`${BASE}/finanzas/cargos`);
  await adm.getByTestId("emitir").getByLabel("Mes").fill("2027-01");
  await adm.getByTestId("emitir").getByRole("button", { name: "Emitir cuotas" }).click();
  await resultado(adm.getByTestId("emitir")).filter({ hasText: "61" }).waitFor();
  await r23.goto(`${BASE}/cuenta`);
  await r23.getByTestId("saldo").filter({ hasText: "Debes $1,000.00" }).waitFor();
  await r23.getByTestId("cargos").getByText("faltan $1,000.00").waitFor();
  ok("al emitir enero, los $500 a favor se aplican: la casa 23 debe $1,000");

  // 9. Extraordinaria solo a 7 y 8
  const extra = adm.getByTestId("cargo-extra");
  await extra.getByLabel("Monto por casa").fill("800");
  await extra.getByLabel("Concepto").fill("Pintura de fachada");
  await extra.getByLabel("Vence el").fill("2027-01-31");
  await extra.getByText("Casas", { exact: true }).waitFor();
  await extra.getByLabel("Casa 7", { exact: true }).check({ force: true });
  await extra.getByLabel("Casa 8", { exact: true }).check({ force: true });
  await extra.getByRole("button", { name: "Crear cargo" }).click();
  await resultado(extra).filter({ hasText: "2 casas" }).waitFor();
  await r78.goto(`${BASE}/cuenta?casa=8`);
  await r78.getByTestId("cargos").getByText("Pintura de fachada").waitFor();
  await r23.reload();
  assert.equal(await r23.getByText("Pintura de fachada").count(), 0);
  ok("cuota extraordinaria solo a las casas 7 y 8; la 23 no la ve");

  // 10. Pago en efectivo registrado por la administración
  const efectivo = adm.getByTestId("pago-admin");
  await efectivo.getByLabel("Casa").selectOption({ label: "Casa 8" });
  await efectivo.getByLabel("Monto").fill("3,800");
  await efectivo.getByRole("button", { name: "Registrar pago" }).click();
  await resultado(efectivo).filter({ hasText: "registrado" }).waitFor();
  await r78.goto(`${BASE}/cuenta?casa=8`);
  await r78.getByTestId("saldo").filter({ hasText: "Estás al corriente" }).waitFor();
  ok("pago en efectivo de la casa 8 cubre diciembre, enero y la pintura");

  // 11. Cancelar un cargo pagado: el dinero queda a favor
  await adm.goto(`${BASE}/finanzas/cargos?casa=8`);
  const fila = adm.getByTestId("cargos-admin").locator("li", { hasText: "Pintura de fachada" });
  await fila.getByRole("button", { name: "Cancelar" }).click();
  await fila.waitFor({ state: "detached" });
  await r78.reload();
  await r78.getByTestId("saldo").filter({ hasText: "A tu favor $800.00" }).waitFor();
  ok("cancelar la pintura ya pagada deja $800 a favor de la casa 8");

  // 12. Comprobante rechazado: el residente ve el motivo
  await r78.goto(`${BASE}/cuenta/pagar?casa=7`);
  await r78.getByLabel("Casa").selectOption({ label: "Casa 7" });
  await r78.getByLabel("Monto pagado").fill("1500");
  await r78.getByTestId("comprobante-input").setInputFiles(facturaPdf);
  await r78.getByText("PDF listo").waitFor();
  await r78.getByRole("button", { name: "Enviar comprobante" }).click();
  await r78.getByTestId("resultado-pago").waitFor();
  await adm.goto(`${BASE}/finanzas`);
  const t7 = adm.getByTestId("pago-7");
  await t7.getByPlaceholder("Motivo del rechazo").fill("El comprobante no muestra el monto");
  await t7.getByRole("button", { name: "Rechazar" }).click();
  await adm.getByText("Nada pendiente").waitFor();
  await r78.goto(`${BASE}/cuenta?casa=7`);
  await r78.getByText("Motivo: El comprobante no muestra el monto").waitFor();
  const pdf = await r78.request.get(`${BASE}/api/pagos/${(await db.query("select id from pagos where estado='rechazado'")).rows[0].id}/comprobante`);
  assert.match(pdf.headers()["content-disposition"], /^attachment/);
  ok("rechazado con motivo: el residente lo lee; el PDF se descarga, no se abre en la página");

  // 13. Gasto con factura y transparencia
  await adm.goto(`${BASE}/finanzas/egresos`);
  const eg = adm.getByTestId("egreso");
  await eg.getByLabel("Concepto").fill("Sueldo de vigilancia, diciembre");
  await eg.getByLabel("Categoría").selectOption("Vigilancia");
  await eg.getByLabel("Monto").fill("12,000");
  await eg.getByTestId("factura-input").setInputFiles(facturaPdf);
  await eg.getByRole("button", { name: "Registrar gasto" }).click();
  await resultado(eg).filter({ hasText: "Gasto registrado" }).waitFor();
  await r23.goto(`${BASE}/transparencia`);
  await r23.getByTestId("resumen").getByText("$5,800.00").waitFor();     // 2,000 + 3,800 cobrados en diciembre
  await r23.getByTestId("resumen").getByText("$12,000.00").first().waitFor();
  await r23.getByTestId("egresos").getByText("Sueldo de vigilancia, diciembre").waitFor();
  const fac = await r23.request.get(`${BASE}${await r23.getByRole("link", { name: "Ver factura" }).getAttribute("href")}`);
  assert.equal(fac.status(), 200);
  assert.equal(await r23.getByText("Casa 8").count(), 0);
  await shot(r23, "p3-transparencia.png");
  ok("todos ven cobrado $5,800, gastado $12,000 y la factura; sin datos de ninguna casa");

  // 14. Reportes CSV: comité sí, residente no
  const com = await entrar("Comité de prueba");
  await com.goto(`${BASE}/finanzas`);
  await com.getByTestId("resumen").waitFor();
  assert.equal(await com.getByRole("button", { name: "Aprobar" }).count(), 0);
  const csv = await com.request.get(`${BASE}/api/reportes/ingresos?mes=2026-12`);
  assert.equal(csv.status(), 200);
  const texto = await csv.text();
  assert.match(texto, /"23","2000.00","transferencia","SPEI 778899"/);
  assert.match(texto, /"8","3800.00","efectivo"/);
  const mor = await (await com.request.get(`${BASE}/api/reportes/morosidad?mes=2026-12`)).text();
  assert.match(mor, /"1","1500.00","1"/);
  assert.equal((await r23.request.get(`${BASE}/api/reportes/ingresos?mes=2026-12`)).status(), 403);
  ok("el comité consulta y descarga CSV sin poder aprobar; un residente recibe 403");

  // 15. Un residente no entra a finanzas ni la guardia a transparencia
  await r23.goto(`${BASE}/finanzas`);
  await r23.waitForURL(`${BASE}/`);
  const g = await entrar("Guardia de prueba");
  await g.goto(`${BASE}/transparencia`);
  await g.waitForURL((u) => !u.pathname.startsWith("/transparencia"));
  ok("un residente no abre /finanzas y la caseta no ve las finanzas");

  console.log(`\nTodas las pruebas pasaron (${n}).`);
} finally {
  await browser.close();
  await db.end();
}
