# Publicar la app (Supabase + Vercel, planes gratuitos)

Unos 30 minutos. No necesitas programar. Los valores secretos van **solo** en las pantallas de
Supabase y Vercel: nunca en un chat, un correo o un grupo de WhatsApp.

Ten a mano el archivo `web/.env.produccion` (está fuera de git). Ya trae la llave de sesión y las
llaves de avisos generadas; ahí vas a ir juntando lo que falta.

## 1. Crear el proyecto en Supabase

1. Entra a supabase.com → **Start your project** → inicia sesión con GitHub.
2. **New project**. Nombre: el de tu condominio. **Database password**: genera una y guárdala
   en tu gestor de contraseñas. **Region: East US (North Virginia)** (queda junto a Vercel y lo
   más cerca de México disponible en ambos). Plan **Free**.
3. Espera a que termine de crearse (1–2 minutos).

## 2. Cargar la base

1. Menú izquierdo → **SQL Editor** → **New query**.
2. Copia todo el contenido de `replica/schema.sql`, pégalo y pulsa **Run**. Debe decir *Success*.
3. Nueva query con `replica/produccion-inicial.sql` (las 61 casas) → **Run**.
4. **Si ya habías cargado una versión anterior** de `schema.sql`, no la vuelvas a pegar: corre
   las migraciones en orden: `replica/migraciones/001-entrada-y-pagos.sql`,
   `002-avisos-y-reservas.sql` y `003-reportes-y-familiares.sql`. Agregan lo nuevo sin borrar
   datos, y repetirlas no hace daño.
5. Después, en la app: **Finanzas → Ajustes** para poner la cuota, el banco y la CLABE, y
   **Reservas → Áreas** para dar de alta el salón, el asador, etc.

## 3. Copiar las conexiones a `.env.produccion`

- **DATABASE_URL**: botón **Connect** (arriba) → **Session pooler** → copia la cadena y cambia
  `[YOUR-PASSWORD]` por la contraseña del paso 1. Debe terminar en `:5432/postgres`.
  *No uses la de puerto 6543 (Transaction pooler): las alarmas en vivo no funcionan con ella.*
- **SUPABASE_URL**: Project Settings → **Data API** → *Project URL* (`https://xxxx.supabase.co`).
- **SUPABASE_ANON_KEY**: Project Settings → **API Keys** → la llave *publishable* (o *anon*).
- **SUPABASE_SERVICE_ROLE_KEY**: misma pantalla → la *secret* (o *service_role*). Esta da control
  total de la base: solo va en Vercel.
- **VAPID_SUBJECT**: cambia el correo por el de la administración.

## 4. Configurar la entrada con código

En Supabase → **Authentication**:

1. **Sign In / Providers** → *Email*: activado. **Allow new users to sign up: desactivado**
   (solo entran las cuentas que da de alta la administración). Si aparece **Email OTP Length**,
   ponlo en **6**.
2. **Emails** → plantilla **Magic Link**. Cambia el cuerpo por:
   ```html
   <h2>Tu código para entrar</h2>
   <p style="font-size:32px;letter-spacing:6px"><strong>{{ .Token }}</strong></p>
   <p>Vence en una hora. Si no lo pediste, ignora este correo.</p>
   ```
   Asunto: `Tu código para entrar`.
3. **Correo propio (recomendado antes de invitar a todos):** el correo que trae Supabase manda
   muy pocos mensajes por hora; sirve para probar con 2 o 3 personas, no para 130.
   Crea una cuenta gratuita en resend.com, y en Supabase → Authentication → **Emails → SMTP
   Settings** pon los datos que te da Resend.

## 5. Publicar en Vercel

1. Entra a vercel.com → inicia sesión con GitHub → plan **Hobby**.
2. **Add New → Project** → importa el repositorio `repositorio`.
3. **Root Directory**: `condominio-app/web`. Framework: Next.js (lo detecta solo).
4. **Environment Variables**: pega todo el contenido de `.env.produccion` (Vercel acepta pegar
   el archivo completo). Confirma que `DEV_LOGIN` sea `0`.
5. **Deploy**.
6. El código está en la rama `claude/charming-fermi-hj1lmq`. Si el primer despliegue no la tomó:
   Settings → **Git** → *Production Branch* → escribe esa rama → vuelve a desplegar.
   (Otra opción es unirla a `main`; avísame y la preparo.)

Vercel te da una dirección como `https://nombre.vercel.app`.

## 6. Tu cuenta de administración

1. Supabase → Authentication → **Users** → **Add user → Create new user**: tu correo, marca
   *Auto Confirm User*. Copia el **UID** que aparece.
2. SQL Editor → nueva query (cambia el UID y tu nombre):
   ```sql
   insert into perfiles (id, nombre, rol) values ('PEGA-AQUI-EL-UID', 'Tu nombre', 'admin');
   ```
3. Abre tu dirección de Vercel → escribe tu correo → te llega el código → entras.
   En **Administración** das de alta a los demás; cada quien entra con su correo.

## 7. La tableta de caseta

1. Da de alta una cuenta con rol **Guardia** y un correo de la caseta al que tengas acceso.
2. En la tableta, abre la dirección, entra con ese correo (la sesión dura 30 días) y agrega la app
   a la pantalla de inicio.
3. Al empezar cada turno: tocar **activar el sonido de alarmas**. Pantalla sin bloqueo y cargador
   conectado.

## 8. Cifrar la conexión a la base (cuando ya funcione todo)

Supabase → Project Settings → **Database → SSL Configuration** → *Download certificate*. Abre el
archivo con un editor de texto, copia todo (incluidas las líneas BEGIN/END) y agrégalo en Vercel
como variable `DATABASE_CA`. Vuelve a desplegar y entra a la app. Si aparece un error de
certificado, borra `DATABASE_CA` y avísame: este paso no lo pude probar contra Supabase.

## Qué revisar la primera semana

- **Consumo en Vercel** (Usage): la caseta deja abierta una conexión en vivo todo el día. No pude
  medir cuánto cuenta eso contra el plan gratuito; si se acerca al límite, hay que cambiar la
  caseta a consultar cada pocos segundos en vez de conexión abierta.
- **Supabase** pausa el proyecto tras una semana sin actividad; con uso diario no debería pasar.
- Que los códigos lleguen (y no a spam) desde el correo propio.
