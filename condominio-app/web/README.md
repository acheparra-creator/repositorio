# App del condominio — primera parte

Pases de visita con QR, escaneo en caseta y alta de residentes.
Plan completo en `../replica/` (recon, arquitectura, esquema, diseño).

## Qué funciona

- **Residente:** crea un pase de visita (un uso, máximo un día), lo comparte por WhatsApp o lo descarga, ve sus pases, revoca, y genera un QR nuevo que invalida el anterior.
- **Caseta:** escanea con la cámara de la tableta o desde una foto; veredicto a pantalla completa (ADELANTE / NO PASA y motivo) con sonido; bitácora del día con intentos rechazados.
- **Administración:** da de alta residentes, guardias y comité; una casa solo tiene un titular.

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
npm run build && PORT=3100 npm start &
NODE_PATH=$(npm root -g) BASE=http://localhost:3100 node e2e/primera-parte.mjs
```

Y las de seguridad del esquema en `../replica/tests/`.

## Pendiente antes de usarla de verdad

- **Inicio de sesión real.** Hoy solo existe la entrada de prueba (`DEV_LOGIN=1`). Falta el enlace por correo o SMS con Supabase Auth.
- **Proyecto de Supabase.** Cargar `../replica/schema.sql`, poner `DATABASE_URL`, `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`. La invitación por correo (`/auth/v1/invite`) está escrita pero no probada contra Supabase.
- **Cámara en la tableta real.** El escaneo se probó leyendo la imagen del QR; el flujo de video en vivo usa el mismo lector pero no se probó con una cámara física.
- Pases de trabajador con foto, botón de pánico, entradas manuales, aviso de privacidad.
