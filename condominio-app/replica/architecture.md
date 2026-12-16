# Arquitectura: app del condominio (funciones tipo CondoVive, a la medida)

Contexto: 61 unidades, ~130 personas, caseta con guardia. Prioridad declarada: **seguridad** (QR para visitas y trabajadores, botón de pánico). Después: cuotas, avisos, reservas, tickets.

## Stack

| capa | elección | por qué |
| --- | --- | --- |
| web y móvil | Next.js (App Router) + TypeScript como **PWA** instalable | una sola base de código para residentes, admin y caseta; sin pasar por App Store para empezar |
| estilos | Tailwind con tokens de `replica-design` | rápido y consistente |
| base de datos | Postgres en **Supabase** | RLS para que cada unidad vea solo lo suyo; Realtime para la alerta de pánico; plan gratis cubre 130 usuarios |
| autenticación | Supabase Auth: enlace mágico por email o código por SMS | sin contraseñas que olvidar; el admin invita, nadie se registra solo |
| archivos | Supabase Storage (buckets privados) | comprobantes, fotos de trabajadores, adjuntos de tickets |
| notificaciones | Web Push (VAPID) desde una Edge Function | gratis; aviso de pánico y de visita en caseta |
| lector de QR | cámara del navegador en la tableta de caseta (librería `@zxing/browser` o similar) | no requiere hardware especial |
| tareas programadas | Supabase Cron (pg_cron) | cuotas del mes, recargos, recordatorios, caducar pases |
| pagos con tarjeta | **ninguno al inicio**; transferencia + comprobante | evita comisiones y trámites; se agrega Mercado Pago o Stripe si de verdad hace falta |
| email | Resend | invitaciones y estados de cuenta |
| hosting | Vercel | despliegue con un push; dominio propio |

Una sola base de datos, sin microservicios.

### Decisión abierta: PWA o app nativa

La PWA alcanza para todo **excepto** una garantía fuerte en el aviso de pánico a vecinos: en iPhone, Web Push solo funciona si la app está instalada en la pantalla de inicio (iOS 16.4+), y el sistema puede retrasar avisos. Por eso el diseño **no depende del push**: la alerta llega primero a la tableta de caseta por Realtime, con alarma sonora. Si después de usarla los vecinos reportan avisos tardíos, el paso siguiente es envolver la misma app con Expo/Capacitor para tener push nativo, o añadir SMS (Twilio, con costo por mensaje).

## Esquema

Tablas: 19 + 1 vista. Acceso: **Row Level Security** en todas las tablas; lo delicado va por funciones `SECURITY DEFINER`. Ver `schema.sql`; pruebas en `tests/`.

| grupo | tablas |
| --- | --- |
| personas | perfiles, unidades, membresias |
| finanzas | cargos, pagos, aplicaciones_pago, egresos, vista saldos_unidad |
| comunicación | avisos, lecturas_aviso, encuestas, votos |
| vida diaria | areas_comunes, reservas, tickets, ticket_mensajes |
| seguridad | pases, accesos, alertas_panico, suscripciones_push |

Reglas que el padrón real obliga a modelar:

- **Una persona, varias unidades** (7 y 8, 12 y 13, 29 y 30, 32 y 33): `membresias` es n-n. Cada unidad sigue pagando y votando por separado.
- **Varias personas por unidad**: un solo `titular` activo por unidad (índice único parcial). El titular paga, vota y da de alta familiares, encargados o inquilinos. "Prestanombres" y "sin escriturar" son notas administrativas, no roles de la app: quien vive o responde es el titular para la app.
- **Roles globales**: admin, comité (ve finanzas y gestiona avisos y tickets), guardia (solo caseta), residente.

Restricciones en la base, no en la pantalla:

- Dos reservas activas no se traslapan en la misma área (restricción de exclusión con `tstzrange`).
- Una sola cuota ordinaria por unidad y mes.
- Un voto por unidad y encuesta, solo del titular y antes del cierre.
- Una sola alerta de pánico activa por persona.
- Un pase de visita dura como máximo 24 horas y se usa una vez; un pase recurrente exige foto, días y horario.

## Diseño de seguridad (lo que importa al condominio)

### Pases con QR

- El QR contiene **solo un token aleatorio de 24 bytes**. La base guarda su hash SHA-256, nunca el token. Si alguien copia la base, no puede fabricar QR.
- **Visita (único)**: un uso, vigencia máx. 24 h. El residente lo comparte por WhatsApp desde la app.
- **Trabajador (recurrente)**: días de la semana, horario (hora local de México) y fecha de fin. **Foto obligatoria**: al escanear, el guardia ve la cara y el nombre. Sin foto, una captura del QR deja pasar a cualquiera.
- El guardia escanea; `validar_pase()` decide y **registra cada intento**, permitido o rechazado, con su motivo: inválido, vencido, ya usado, hoy no le toca, fuera de horario, revocado.
- El residente revoca un pase en cualquier momento (por ejemplo, despidió al trabajador).
- Entradas sin QR (gas, paquetería, policía): el guardia las registra a mano con nombre, placa y unidad.

### Botón de pánico

1. El residente **mantiene presionado 3 s**; corre una cuenta regresiva de **10 s** para cancelar. Solo entonces se crea la alerta.
2. La alerta guarda quién, qué unidad, tipo (emergencia, intruso, médica, incendio) y ubicación GPS si el teléfono la da.
3. **Canal principal: caseta.** La tableta escucha `alertas_panico` por Realtime y suena una alarma a pantalla completa con unidad y tipo. Funciona mientras la tableta esté encendida y con internet.
4. **Canal secundario: vecinos y comité**, por Web Push. Sin garantía de entrega inmediata (ver la decisión abierta).
5. En la pantalla de quien la activó: **botón directo al 911**. La app no sustituye a la policía.
6. Cierre: el guardia o el comité la marca "atendida" o "falsa" con nota. Quien la activó puede marcarla "falsa". Queda historial con autor.

### Otras reglas

- Ningún residente ve datos de otra unidad: cargos, pagos, pases, bitácora.
- Los egresos sí son visibles para todos (transparencia, pedido en el roadmap del original).
- Un residente no puede cambiarse de rol ni editar un pase salvo para revocarlo (probado).
- Archivos en buckets privados con URLs firmadas de corta vida.
- Requisito de operación, no de código: la caseta necesita internet estable y respaldo de energía. Si se cae, el guardia vuelve a la libreta.

## API

Casi todo es lectura y escritura directa con el cliente de Supabase bajo RLS. Funciones y rutas propias:

| método / ruta | hace | quién | entrada | salida | flujo |
| --- | --- | --- | --- | --- | --- |
| rpc `crear_pase` | crea pase y devuelve el token una sola vez | miembro de la unidad | unidad, tipo, nombre, vigencia, días, horario, foto | token para el QR | F07 |
| rpc `validar_pase` | valida, registra acceso, suma uso | guardia | token, sentido | permitido, motivo, nombre, unidad, foto | F07 |
| update `pases.revocado_el` | revoca | miembro de la unidad, staff | id | — | F07 |
| insert `accesos` (manual) | entrada sin QR | guardia | nombre, placa, unidad | — | F07 |
| insert `alertas_panico` | dispara alerta | residente activo | tipo, unidad, lat/lng | id | F08 |
| rpc `cerrar_alerta` | atendida, falsa o cancelada | autor, guardia, staff | id, estado, nota | — | F08 |
| POST `/api/push/alerta` (Edge Function, disparada por webhook de BD) | envía Web Push a todos | sistema | alerta | — | F08 |
| POST `/api/invitar` | crea usuario y membresía, manda enlace | admin; titular para su unidad | email/teléfono, unidad, tipo | — | alta |
| insert `pagos` + subida a Storage | registra comprobante | miembro de la unidad | monto, fecha, método, archivo | id | F01 |
| POST `/api/pagos/:id/revisar` | aprueba o rechaza y aplica a cargos | admin | decisión, aplicaciones | — | F01 |
| POST `/api/cuotas/emitir` | genera cuotas del mes | admin, cron | periodo | n cargos | F02 |
| insert `reservas` / update a cancelada | reserva o cancela | miembro de la unidad | área, inicio, fin | — | F03 |
| insert `tickets`, `ticket_mensajes` | abre o responde ticket | residente, staff | texto, adjuntos | — | F04 |
| insert `avisos` | publica aviso + push | staff | título, cuerpo | — | F05 |
| insert `votos` | vota | titular | encuesta, opción | — | F06 |
| GET `/api/reportes/:tipo.csv` | ingresos, egresos, morosidad, accesos | staff | periodo | CSV | — |

Webhooks de entrada: ninguno al inicio (sin pasarela de pago).
Webhooks internos: insert en `alertas_panico` o `avisos` → Edge Function de push.

Tareas programadas (America/Mexico_City):

| tarea | cuándo | qué hace |
| --- | --- | --- |
| emitir cuotas | día 1, 06:00 | cargo ordinario por unidad (idempotente por índice único) |
| recordatorio de pago | día de corte −3 y +1 | push y email a unidades con saldo |
| recargos | día de corte +1 | recargo a unidades morosas según ajustes |
| limpiar pases | diario 03:00 | nada se borra; marca para ocultar los vencidos en la app |

## Lo que puede fallar

- **Zona horaria:** las ventanas de pases recurrentes se evalúan en hora de México dentro de la base, no en el teléfono. México no usa horario de verano desde 2022, pero se deja en `America/Mexico_City` por si cambia.
- **Idempotencia:** emitir cuotas dos veces no duplica (índice único). El webhook de push puede llegar dos veces; se tolera (dos avisos son mejor que ninguno).
- **Carreras:** dos guardias escanean el mismo QR único a la vez; `validar_pase` bloquea la fila (`for update`), solo uno pasa. Probado con uso secuencial; falta prueba concurrente.
- **Entrega de push:** sin garantía; por eso la caseta usa Realtime.
- **Falsas alarmas:** presión de 3 s + 10 s para cancelar + autor registrado. Si hay abuso, el reglamento decide la sanción, no la app.
- **Privacidad:** fotos de trabajadores y bitácora de accesos son datos personales (LFPDPPP). Hace falta aviso de privacidad, y conviene definir cuánto tiempo se guarda la bitácora (propuesta: 12 meses).
- **Tamaño de archivos:** comprobantes hasta 10 MB; videos de tickets hasta 50 MB (el plan gratis de Supabase tiene 1 GB de Storage).
- **Conciliación:** aplicar un pago a varios cargos o dejar saldo a favor es la lógica más propensa a errores; se hace en una sola transacción.

## Orden de construcción

1. **Rebanada vertical (seguridad primero):** login por invitación, una unidad, crear pase de visita, compartir QR, la caseta lo escanea y ve "adelante". Pantallas S01, S10, S40, S41. Tablas: perfiles, unidades, membresias, pases, accesos. Esto prueba el stack con lo que más le importa al condominio.
2. **Seguridad completa:** pases recurrentes con foto, revocar, entrada manual, bitácora; botón de pánico con alarma en caseta, push y 911. Pantallas S10, S40, S41 y S11 (pánico, nueva).
3. **Alta del padrón:** importación de las 61 unidades y sus personas desde el Excel del condominio (el archivo no se sube al repositorio), invitaciones por email o SMS.
4. **Finanzas (must):** cuotas, estado de cuenta, comprobantes, validación, egresos, reportes. S02–S04, S20–S26.
5. **Comunicación y vida diaria (must/should):** avisos con lectura, reservas con calendario único, tickets con fotos y video, encuestas.
6. **Could:** recordatorios, recargos, multas, mantenimiento preventivo, paquetería, pagos con tarjeta.
7. **Mejoras de `replica-entrepreneur`**, cuando corra.

Nota sobre la hoja de ruta de Réplica: los pasos `replica-brand`, `replica-launch` y la parte de tiendas de `replica-deploy` sirven para vender una app. Para uso de un solo condominio bastan un nombre propio, sin ninguna referencia a CondoVive, y un despliegue privado.
