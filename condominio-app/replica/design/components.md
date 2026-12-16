# Componentes

Sistema propio. Fuente **Atkinson Hyperlegible** (licencia OFL, diseñada para baja visión), con Inter de respaldo. Iconos **Lucide** (ISC). Sin logotipos, iconos, textos ni colores de CondoVive.

Principios, por el padrón real (todas las edades) y por la prioridad de seguridad:

1. Texto base de 18px; nada por debajo de 15px.
2. Todo lo que se toca mide 48px o más; las acciones principales, 56px.
3. Un ícono nunca va solo: siempre lleva texto.
4. El color nunca es la única señal: "permitido" y "rechazado" también cambian de ícono y de palabra.
5. La caseta usa tema oscuro (24 h, menos brillo de noche) y veredictos a pantalla completa.

IDs de pantalla según `recon.md`; S11 (pánico) y S12 (pases) son nuevas.

---

### Botón
- variantes: primario (accent), secundario (borde), fantasma, peligro (danger)
- tamaños: md 48px, lg 56px (acción principal de la pantalla), sm 40px solo en tablas de admin con ratón
- estados: normal, hover, presionado, focus-visible (anillo 3px `focus`, separación 2px), deshabilitado (opacidad 50% + `aria-disabled`), cargando (spinner + texto se queda para lectores de pantalla)
- tokens: radio md, texto base/600
- a11y: `<button>` real; el texto dice la acción ("Crear pase", no "Aceptar")
- usado en: todas

### Campo de texto
- variantes: texto, teléfono, fecha, hora, número (montos), área de texto
- estados: normal, foco, error (borde y mensaje `danger` debajo, con ícono), deshabilitado
- tokens: alto 52px, borde `border-input` (4.6:1), radio md, etiqueta siempre visible arriba (nunca solo placeholder)
- a11y: `<label for>`, error enlazado con `aria-describedby`, `inputmode` correcto (montos: decimal)
- usado en: S04, S10, S12, S21, S22

### Selector de días (pase recurrente)
- 7 botones conmutables L M M J V S D, cada uno 48×48, con nombre completo para lectores de pantalla
- estados: apagado, encendido (accent), foco
- a11y: grupo `role="group"` con `aria-pressed` en cada día
- usado en: S12

### Tarjeta
- variantes: normal, destacada (`accent-soft`), alerta (`danger-soft`)
- tokens: fondo bg, borde border, radio lg, sombra card, padding 16–24
- usado en: S02, S03, S06, S12

### Insignia de estado
- valores: pendiente (warning), aprobado/permitido (success), rechazado (danger), vigente (accent), vencido/revocado (text-muted)
- siempre ícono + palabra; fondo `*-soft`, texto en el color fuerte
- usado en: S04, S08, S12, S23, S29, S41

### Barra de pestañas (residente, móvil)
- 4 destinos: Inicio, Pases, Pagos, Más. El botón de pánico **no** va en la barra (evita toques accidentales); vive en Inicio
- alto 64px, ícono + texto, activo en accent
- usado en: S02–S12

### Tarjeta QR (pase)
- QR grande (mín. 240px) sobre blanco con margen de 4 módulos; nombre del visitante, unidad, vigencia en texto
- acciones: "Enviar por WhatsApp" (primario), "Revocar" (peligro, con confirmación)
- estados: vigente, usado, vencido, revocado (QR atenuado y tachado, con insignia)
- a11y: el QR lleva `alt` con nombre y vigencia; nunca muestra el token en texto
- usado en: S10, S12

### Botón de pánico
- círculo de 160px, `danger`, texto "SOS" y debajo "Mantén 3 segundos"; la etiqueta accesible explica la acción completa
- interacción: mantener **3 s** con anillo de progreso → pantalla de **10 s** con cuenta regresiva grande y botón "Cancelar" de 56px → alerta enviada
- tras enviar: pantalla roja con "Alerta enviada a caseta y vecinos", botón "Llamar al 911" (`tel:911`) y "Fue un error"
- tipo opcional (emergencia, intruso, médica, incendio) **después** de enviar, nunca antes: no retrasa la alerta
- estados: reposo, presionando (progreso), cuenta regresiva, enviada, sin conexión (mensaje + botón 911 al frente)
- a11y: alternativa para quien no puede mantener presionado: doble toque abre la cuenta regresiva; vibración en cada fase
- usado en: S02, S11

### Veredicto de caseta
- pantalla completa tras escanear, 4 s o hasta tocar
- **Adelante**: fondo `caseta-ok`, ícono de palomita 96px, "ADELANTE" en tipo caseta (64px), nombre, unidad y **foto** del trabajador a 240px
- **No pasa**: fondo `caseta-no`, ícono X, "NO PASA" y el motivo en grande ("Pase vencido", "Hoy no le toca")
- sonido distinto para cada uno (tonos propios)
- a11y: el color no es la única señal (ícono y palabra), texto ≥ 28px
- usado en: S40

### Alarma de pánico (caseta)
- pantalla completa `caseta-alerta`, se impone a cualquier otra vista; parpadeo lento (máx. 2 por segundo, respeta límites de fotosensibilidad)
- contenido: "ALERTA", unidad en tipo caseta, tipo, nombre, hora, mapa si hay GPS
- acciones: "Voy en camino" (registra al guardia), "Atendida", "Falsa alarma"; sonido en bucle hasta la primera acción
- si llegan varias: una pila, la más reciente arriba
- usado en: S40, S41

### Lista de bitácora (caseta y admin)
- filas: hora, nombre, unidad, método (QR/manual), resultado (insignia)
- filtros: hoy, rechazados, por unidad
- usado en: S41, S25

### Aviso vacío / sin conexión
- texto propio por pantalla ("Aún no tienes pases. Crea uno para tu próxima visita."), ícono Lucide, una acción
- sin conexión: franja `warning-soft` arriba; en caseta, franja roja persistente "Sin internet: registra en libreta"

### Diálogo de confirmación
- para acciones que no se deshacen: revocar pase, rechazar pago, cerrar alerta
- título que nombra la acción, botón principal con el verbo, foco atrapado, Esc cierra
- base accesible: Radix Dialog (shadcn/ui)
