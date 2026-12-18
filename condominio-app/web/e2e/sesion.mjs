// Renovación de la sesión. Requiere la base local y SESSION_SECRET en el entorno.
//   BASE=http://localhost:3100 node e2e/sesion.mjs
import assert from "node:assert/strict";
import { SignJWT, decodeJwt } from "jose";
import pg from "pg";
const BASE = process.env.BASE ?? "http://localhost:3100";
const R23 = "00000000-0000-0000-0000-000000000023";
const llave = new TextEncoder().encode(process.env.SESSION_SECRET);
const ahora = Math.floor(Date.now() / 1000), DIA = 86400;
const token = (iat, exp, k = llave) => new SignJWT({ sub: R23 }).setProtectedHeader({ alg: "HS256" }).setIssuedAt(iat).setExpirationTime(exp).sign(k);
const pedir = async (t, ruta = "/", o = {}) => {
  const r = await fetch(BASE + ruta, { redirect: "manual", headers: { cookie: `sesion=${t}` }, ...o });
  return { r, nueva: r.headers.getSetCookie().find((c) => c.startsWith("sesion=")) };
};
let n = 0; const ok = (m) => console.log(`✓ ${++n}. ${m}`);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
try {
  let x = await pedir(await token(ahora - 29 * DIA, ahora + DIA));
  assert.equal(x.r.status, 200); assert.ok(x.nueva);
  const p = decodeJwt(x.nueva.split(";")[0].slice(7));
  assert.equal(p.sub, R23); assert.ok(p.exp - ahora > 89 * DIA); assert.match(x.nueva, /HttpOnly/i); assert.match(x.nueva, /Secure/i);
  ok("una sesión vieja se renueva por 90 días al abrir la app");
  x = await pedir(await token(ahora - 3600, ahora + 90 * DIA)); assert.equal(x.r.status, 200); assert.ok(!x.nueva);
  ok("una sesión de hoy no se vuelve a firmar");
  x = await pedir(await token(ahora - 100 * DIA, ahora - DIA)); assert.match(x.r.headers.get("location"), /entrar/); assert.ok(!x.nueva);
  ok("una sesión vencida no se renueva: pide código");
  x = await pedir(await token(ahora - 29 * DIA, ahora + DIA, new TextEncoder().encode("x".repeat(40)))); assert.match(x.r.headers.get("location"), /entrar/); assert.ok(!x.nueva);
  ok("una sesión falsificada no entra ni se renueva");
  x = await pedir(await token(ahora - 29 * DIA, ahora + DIA), "/api/alertas"); assert.ok(x.nueva);
  ok("la consulta periódica de alertas mantiene viva la sesión de la caseta");
  x = await pedir(await token(ahora - 29 * DIA, ahora + DIA), "/", { method: "POST" }); assert.ok(!x.nueva);
  ok("al salir (POST) no se renueva");
  await db.query("update perfiles set activo = false where id = $1", [R23]);
  x = await pedir(await token(ahora - 29 * DIA, ahora + DIA)); assert.match(x.r.headers.get("location"), /entrar/);
  ok("quien está dado de baja no entra aunque su sesión siga vigente");
  console.log(`\n${n} pasos OK`);
} catch (e) { console.error("FALLA:", e.message); process.exitCode = 1; }
finally { await db.query("update perfiles set activo = true where id = $1", [R23]); await db.end(); }
