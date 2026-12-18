# Publicar la app (Supabase + Vercel, planes gratuitos)

Unos 30 minutos. No necesitas programar. Los valores secretos van **solo** en las pantallas de
Supabase y Vercel: nunca en un chat, un correo o un grupo de WhatsApp.

Ten a mano el archivo `web/.env.produccion` (está fuera de git). Ya trae la llave de sesión y las
llaves de avisos generadas; ahí vas a ir juntando lo que falta.

**Antes de empezar, junta esto:**
- El nombre con el que el condominio responde por los datos (por ejemplo, "Administración del
  Condominio …") y un correo de la administración. Van en el aviso de privacidad.
- El padrón en Excel: una fila de títulos con `casa, nombre, correo, telefono, tipo, rol`
  (hay un ejemplo con datos ficticios en `web/scripts/padron-ejemplo.csv`). Cada persona necesita
  su propio correo para entrar. **Ese archivo no se sube a GitHub ni se manda por WhatsApp.**
- Que el comité lea el aviso de privacidad (`/privacidad` en la app) y lo apruebe. Lo escribí a
  partir de lo que la app guarda de verdad, pero no es asesoría legal.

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
- **VAPID_SUBJECT**: `mailto:` seguido del correo de la administración.
- **AVISO_RESPONSABLE** y **AVISO_CONTACTO**: el nombre y el correo para el aviso de privacidad.

Si tienes Node 22.18 o más nuevo en tu computadora, revisa el archivo antes de seguir (no muestra
ningún valor, solo dice qué falta):

```bash
node scripts/revisar-produccion.mjs .env.produccion
```

Si no lo tienes, no pasa nada: la app hace la misma revisión al arrancar en Vercel, y si algo falta
no arranca y lo dice en **Logs**.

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
3. **Correo propio (necesario antes de invitar a todos).** El correo que trae Supabase es solo
   para pruebas: manda muy pocos mensajes y, hasta donde sé (no lo pude comprobar), solo a correos del
   equipo del proyecto. Lo más simple y gratis es usar una cuenta de Gmail de la administración:
   1. En esa cuenta de Google: **Seguridad → Verificación en dos pasos** (activarla) →
      **Contraseñas de aplicaciones** → crea una llamada "Condominio". Te da 16 letras.
   2. Supabase → Authentication → **Emails → SMTP Settings** → *Enable custom SMTP*:
      host `smtp.gmail.com`, puerto `587`, usuario: el correo de Gmail, contraseña: las 16 letras,
      remitente: el mismo correo, nombre: el del condominio.
   3. Pruébalo contigo antes de invitar a los demás. Gmail permite unos cientos de correos al día:
      sobra para 130 personas.
   Si algún día compran un dominio propio, conviene cambiar a un servicio como Resend o Brevo
   (necesitan verificar el dominio).

## 5. Publicar en Vercel

1. Entra a vercel.com → inicia sesión con GitHub → plan **Hobby**.
2. **Add New → Project** → importa el repositorio `repositorio`.
3. **Root Directory**: `condominio-app/web`. Framework: Next.js (lo detecta solo).
4. **Environment Variables**: pega todo el contenido de `.env.produccion` (Vercel acepta pegar
   el archivo completo). Confirma que `DEV_LOGIN` sea `0`. Aunque se quedara en 1, la entrada de
   prueba no funciona en Vercel; y la app se niega a arrancar para que lo corrijas.
5. **Deploy**. (La región ya queda fijada en `vercel.json`: Washington, D.C., junto a la base.)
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
4. **Administración → Cargar el padrón completo desde Excel**. En Excel: *Archivo → Guardar como →
   CSV UTF-8*, y súbelo. Primero ves la revisión (errores línea por línea, casas sin titular) y no se
   guarda nada; corrige el Excel y vuelve a subirlo las veces que haga falta. Cuando esté bien,
   **Dar de alta a N personas**. Si algo falla a la mitad, súbelo otra vez: quien ya quedó se salta.
5. Después cada titular puede agregar a su familia, encargado o inquilino desde **Mi casa**, y tú
   das de baja a quien se va desde **Administración**.

## 7. La tableta de caseta

1. Da de alta una cuenta con rol **Guardia** y un correo de la caseta al que tengas acceso.
2. En la tableta, abre la dirección, entra con ese correo (la sesión se renueva con el uso; vence tras 90 días sin abrir la app) y agrega la app
   a la pantalla de inicio.

**Cómo instalarla en cada teléfono (para que lleguen las alertas):**
- **iPhone:** abrir la dirección en **Safari** → botón Compartir → *Agregar a pantalla de inicio* →
  abrir la app desde ese ícono → **Activar avisos**. En iPhone los avisos solo llegan así
  (requiere iOS 16.4 o más nuevo); desde Safari sin instalar no llegan.
- **Android:** abrir en Chrome → menú ⋮ → *Instalar app* (o *Agregar a pantalla principal*) →
  **Activar avisos**.
3. Al empezar cada turno: tocar **activar el sonido de alarmas**. Pantalla sin bloqueo y cargador
   conectado.

## 8. Verificar el servidor de la base (cuando ya funcione todo)

La conexión entre Vercel y Supabase ya va cifrada siempre. Este paso agrega que la app compruebe
que habla con el servidor verdadero de Supabase y no con un impostor.

Supabase → Project Settings → **Database → SSL Configuration** → *Download certificate*. Abre el
archivo con un editor de texto, copia todo (incluidas las líneas BEGIN/END) y agrégalo en Vercel
como variable `DATABASE_CA`. Vuelve a desplegar y entra a la app. Si aparece un error de
certificado, borra `DATABASE_CA` y avísame: este paso no lo pude probar contra Supabase.

## Qué revisar la primera semana

- **Consumo en Vercel** (Usage): en Vercel la conexión en vivo va apagada a propósito (una conexión
  abierta todo el día gastaría la cuota gratis); las pantallas consultan cada pocos segundos y la
  caseta revisa alarmas cada 5. En la prueba la alarma llegó a la caseta en 2.3 s. Revisa en
  *Usage* que *Function Invocations* y *Fluid Active CPU* vayan muy por debajo del límite; no
  pude medirlo con tráfico real.
- **Registros** (Logs): si algo falla, el motivo aparece ahí.
- **Supabase** pausa el proyecto tras una semana sin actividad; con uso diario no debería pasar.
- Que los códigos lleguen (y no a spam) desde el correo propio.
