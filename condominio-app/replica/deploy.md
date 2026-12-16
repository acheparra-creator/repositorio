# Lista de revisión para publicar: Mi condominio

Fecha: 2026-12-16 · Base: commit df4176b más los cambios de "Preparar publicación" · **Visto bueno del usuario para publicar: todavía no**

Todo lo que se pudo comprobar en esta máquina está marcado con su resultado. Lo que requiere las
cuentas de Supabase y Vercel lo hace el usuario siguiendo `web/PUBLICAR.md`; esta sesión no puede
llegar a supabase.com ni a vercel.com.

## Antes de publicar (todo debe pasar)

- [x] Pruebas de extremo a extremo: **98 de 98** (primera parte 15, seguridad 17, pagos 17,
      avisos y reservas 13, reportes y familia 14, entrada por correo 13, publicación 9).
      Seguridad también pasó con la conexión en vivo apagada, como quedará en Vercel (17 de 17).
- [x] Reglas de la base: **104 OK, 0 fallas** (seguridad 14, finanzas 35, avisos y reservas 27,
      reportes y familia 28).
- [x] Sin errores graves abiertos conocidos.
- [x] Paridad: **las 21 funciones indispensables, hechas**; puntaje 89.3. Faltan (todas "deseables"):
      encuestas, documentos, envío masivo de estados de cuenta, recargos automáticos; y el pago con
      tarjeta (opcional).
- [x] Nada de la marca original en el código que se publica (`sweep.py` sobre `condominio-app`:
      limpio). Los colores del original no se conocen (no se pudo abrir su sitio), así que ese
      punto del barrido no se comprobó; la paleta propia se definió desde cero en `replica/design`.
- [x] Compilación de producción (`next build`) sin errores; TypeScript y ESLint limpios.
- [x] Aviso de privacidad en `/privacidad`, visible sin entrar y enlazado desde la entrada y el
      inicio. Lista a Supabase, Vercel y los servicios de notificaciones. **Borrador: debe aprobarlo
      el comité; no es asesoría legal.**
- [x] Una sola cookie (la sesión): no hace falta aviso de cookies.
- [x] Bajas: la administración da de baja y reactiva a cualquier persona; el titular, a su
      familia. La baja corta la sesión abierta. **No borra datos**: la bitácora y los pagos se
      conservan. Si alguien pide que se borren sus datos (derecho ARCO), hoy se hace a mano en
      Supabase.
- [x] Ícono, nombre, título e íconos para iPhone y Android propios; manifiesto para instalar la
      app (sin él, el iPhone no recibe avisos). Fuera de los buscadores (noindex).
- [ ] Tienda de apps: no aplica (es app web instalable).

## Protecciones agregadas para producción

- [x] La app no arranca en Vercel si falta configuración o si `DEV_LOGIN=1`, y dice por qué en
      Logs. Comprobado simulando Vercel: respondió 500 y listó cada problema.
- [x] La entrada de prueba no funciona en Vercel ni con Supabase configurado, aunque
      `DEV_LOGIN=1`. Comprobado: con Supabase configurado mostró la entrada por correo.
- [x] La conexión a la base va cifrada siempre fuera de la máquina local (antes, sin
      `DATABASE_CA`, iba en claro). Comprobado contra Postgres local: `ssl: true`.
- [x] Cabeceras de seguridad (HSTS, sin iframes, nosniff, referrer, cámara solo para la app).
- [x] Conexión en vivo apagada en Vercel para no agotar la cuota gratis; alarma a la caseta en
      2.3 s por consulta periódica.
- [x] Carga del padrón desde Excel dentro de la app, con revisión previa; repetirla no duplica.
- [x] `*.csv` y `*.xlsx` fuera de git (solo el ejemplo ficticio).

## Producción (lo hace el usuario con `web/PUBLICAR.md`)

- [ ] Proyecto propio en Supabase (no el de pruebas), región East US. Plan gratis: **sin respaldos
      automáticos descargables**; ver "Riesgos".
- [ ] Esquema y casas cargados; migraciones solo si ya había una versión anterior.
- [ ] Variables en Vercel (nombres de `web/.env.example`); `scripts/revisar-produccion.mjs` en verde.
- [ ] Entrada con código: registro abierto desactivado, plantilla del código, SMTP propio (Gmail
      con contraseña de aplicación).
- [ ] Cuenta de administración, padrón cargado, Ajustes (cuota y CLABE) y Áreas comunes.
- [ ] Tableta de caseta con cuenta de guardia.
- [ ] Pagos con tarjeta: no aplica. OAuth: no aplica.

## Dominio

- [ ] No hace falta: la dirección `nombre.vercel.app` funciona con HTTPS. Si después compran un
      dominio: registro A `@` y CNAME `www` → `cname.vercel-dns.com` (Vercel muestra los valores
      exactos), y SPF/DKIM/DMARC del proveedor de correo.

## Vigilar la primera semana

- [ ] Vercel → Usage: invocaciones y CPU activa muy por debajo del límite.
- [ ] Vercel → Logs: sin errores repetidos.
- [ ] Supabase → espacio de la base (límite gratis 500 MB; los comprobantes y fotos van ahí).
- [ ] Que los códigos lleguen y no caigan en spam.
- [ ] Hacer en el sitio real: entrar, crear un pase, escanearlo en la caseta, botón de pánico de
      prueba avisando antes a todos, subir un comprobante, un reporte con foto; en un iPhone
      instalado y en un Android.
- [ ] Monitoreo de caídas: opcional (por ejemplo, un servicio gratis que revise `/entrar` cada 5 min).

## Riesgos que siguen abiertos

- Nada se probó contra Supabase ni Vercel reales: entrada por correo, alta de cuentas, conexión,
  certificado y consumo.
- No se probaron avisos en teléfonos reales ni la cámara de un iPhone.
- Respaldo: el plan gratis de Supabase no da respaldos descargables. Recomendación: exportar la
  base una vez al mes (Supabase → Database → Backups, o `pg_dump`); puedo preparar un script.
- Las cuotas mensuales se emiten a mano; no hay recargos ni recordatorios automáticos.
