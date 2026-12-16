# App del condominio

Seguridad primero: pases con QR para visitas y trabajadores, caseta, botón de pánico y alta de residentes.
Plan completo en `../replica/` (recon, arquitectura, esquema, diseño).

## Qué funciona

- **Residente:** crea un pase de visita (un uso, máximo un día), lo comparte por WhatsApp o lo descarga, ve sus pases, revoca, y genera un QR nuevo que invalida el anterior.
- **Caseta:** escanea con la cámara de la tableta o desde una foto; veredicto a pantalla completa (ADELANTE / NO PASA y motivo) con sonido; bitácora del día con intentos rechazados.
- **Trabajadores:** pase recurrente con días, horario, fecha de fin y **foto obligatoria** (se reduce en el teléfono). La caseta ve la foto al escanear; otra casa no puede verla.
- **Entrada sin QR:** la caseta registra gas, paquetería o policía con nombre, casa y placa.
- **Botón de pánico:** mantener 3 s (o doble toque / Enter), 10 s para cancelar, botón al 911, tipo opcional después de enviar, "fue un error". La caseta ve una alarma a pantalla completa con sirena al instante (LISTEN/NOTIFY + Server-Sent Events, con consulta de respaldo cada 5 s); toma la alerta ("voy en camino") y la cierra como atendida o falsa. Los vecinos ven el aviso en su inicio y reciben push si lo activaron.
- **Administración:** da de alta residentes, guardias y comité; una casa solo tiene un titular.
- **Pagos:** la administración fija la cuota, la CLABE y el día de vencimiento; emite la cuota del mes a las 61 casas (repetir no duplica) y crea cuotas extraordinarias o multas para todas o algunas casas. El residente ve su saldo, sus cargos (pagado, parcial, por pagar, vencido) y los datos para transferir; sube el comprobante (la foto se reduce en el teléfono, o PDF de hasta 1 MB). La administración lo aprueba o lo rechaza con motivo. Un pago aprobado cubre primero los cargos más antiguos; lo que sobra queda a favor y se aplica solo a los cargos siguientes. También registra pagos en efectivo, cancela cargos y registra gastos con factura.
- **Transparencia:** todos los vecinos ven lo cobrado, lo gastado y cada gasto con su factura, sin datos de ninguna casa. El comité consulta las finanzas y descarga CSV (ingresos, egresos, morosidad) sin poder aprobar.
- **Avisos:** administración y comité publican; los importantes salen en rojo en el inicio de cada vecino y llegan como notificación a quien la activó. Abrir un aviso cuenta como leído; el staff ve «leído en N de M casas» y cuáles faltan (basta que lea alguien de la casa).
- **Reservas:** la administración da de alta las áreas con horario, máximo de horas, días de anticipación, si requiere aprobación y si solo reservan casas al corriente. El vecino ve la agenda del día con huecos libres, reserva, cancela y ve sus reservas; los demás solo ven «Ocupado», sin saber qué casa. La base impide encimar reservas y aplica las reglas aunque alguien se salte la pantalla. La caseta ve las reservas de hoy con casa y nota.
- **Entrada real:** código de 6 dígitos por correo (Supabase Auth). Solo cuentas dadas de alta; máximo 3 correos y 5 códigos equivocados por persona cada 15 minutos. Código y no enlace porque en iPhone el enlace abre Safari y no la app instalada.

Para publicar: `PUBLICAR.md`. Lista de revisión antes de publicar: `../replica/deploy.md`.

Scripts: `scripts/revisar-produccion.mjs` (revisa `.env.produccion` sin mostrar valores) y
`scripts/importar-padron.mjs` (carga el padrón desde la terminal; lo normal es hacerlo en la app).

Todas las reglas viven en la base (Row Level Security y funciones SQL), no solo en la pantalla.

## Correr en local

Necesitas Node 20+ y Postgres 15+.

```bash
cp .env.example .env.local      # llena DATABASE_URL y SESSION_SECRET; DEV_LOGIN=1
npm install
set -a; . ./.env.local; set +a; ./scripts/db-reset.sh   # base local con 61 casas y usuarios ficticios
npm run dev
```

Abre http://localhost:3000/entrar y elige un usuario de prueba.

## Pruebas

```bash
# certificado de prueba para el receptor push falso (web-push siempre usa HTTPS)
openssl req -x509 -newkey rsa:2048 -nodes -keyout /tmp/push.key -out /tmp/push.crt -days 2 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost"
npm run build && PORT=3100 NODE_EXTRA_CA_CERTS=/tmp/push.crt npm start &
set -a; . ./.env.local; set +a
./scripts/db-reset.sh && NODE_PATH=$(npm root -g) node e2e/primera-parte.mjs
./scripts/db-reset.sh && NODE_PATH=$(npm root -g) PUSH_CERT=/tmp/push.crt PUSH_KEY=/tmp/push.key node e2e/seguridad.mjs
./scripts/db-reset.sh && NODE_PATH=$(npm root -g) node e2e/pagos.mjs
./scripts/db-reset.sh && NODE_PATH=$(npm root -g) PUSH_CERT=/tmp/push.crt PUSH_KEY=/tmp/push.key node e2e/comunidad.mjs
./scripts/db-reset.sh && NODE_PATH=$(npm root -g) PUSH_CERT=/tmp/push.crt PUSH_KEY=/tmp/push.key node e2e/reportes.mjs
# publicación: servidor con EVENTOS_EN_VIVO=0 AVISO_RESPONSABLE="Condominio de Prueba" AVISO_CONTACTO=contacto@example.com
./scripts/db-reset.sh && NODE_PATH=$(npm root -g) node e2e/publicacion.mjs
# entrada por correo: servidor con DEV_LOGIN=0 SUPABASE_URL=http://localhost:3998 SUPABASE_ANON_KEY=anon-prueba SUPABASE_SERVICE_ROLE_KEY=service-prueba
./scripts/db-reset.sh && NODE_PATH=$(npm root -g) node e2e/entrada.mjs
```

Y las de la base (seguridad, finanzas, avisos y reservas, reportes y familia): `PGHOST=localhost PGUSER=postgres ../replica/tests/correr.sh`.

## Pendiente antes de usarla de verdad

- **Entrada por correo contra Supabase real.** Probada contra un Supabase Auth simulado (13 pruebas); falta confirmarla con el proyecto real.
- **Cámara en la tableta real.** El escaneo se probó leyendo la imagen del QR; el flujo de video en vivo usa el mismo lector pero no se probó con una cámara física.
- **Push en teléfonos reales.** Probado que el servidor envía el aviso cifrado; no probado que Android/iPhone lo muestren. En iPhone solo funciona con la app agregada a la pantalla de inicio (iOS 16.4+), y el sistema puede retrasarlo. Por eso la alarma principal es la tableta de caseta.
- **Sonido en caseta.** El navegador exige un toque antes de permitir sonido: al empezar el turno el guardia toca "activar el sonido de alarmas". La tableta debe quedarse con la app abierta, sin bloqueo de pantalla y con cargador.
- **En Supabase**, usar el *Session pooler* (puerto 5432, funciona con IPv4 desde Vercel), nunca el *Transaction pooler* (6543): las alertas en vivo usan LISTEN/NOTIFY.
- **Espacio para comprobantes.** Se guardan en la base (0.5 GB en el plan gratuito). Una captura reducida pesa de 100 a 400 KB: con 61 casas al mes son de 70 a 290 MB al año. Antes del primer año hay que pasarlos a Supabase Storage (1 GB gratis aparte) o borrar los de pagos aprobados con más de 12 meses.
- **Cuotas automáticas.** Hoy la administración pulsa «Emitir cuotas» cada mes. Falta programarlo (pg_cron en Supabase), igual que los recargos por mora y los recordatorios de pago.
- Aviso de privacidad (fotos de trabajadores y bitácora son datos personales) y plazo de conservación.
