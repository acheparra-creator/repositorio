# Mapa de reconocimiento: CondoVive (web admin + app móvil de residentes)

Alcance: el ciclo central de un solo condominio. Cuotas y estado de cuenta, comprobantes, avisos, reservas, tickets, encuestas y visitas.
Para: uso propio de un condominio, no un producto para vender.
Fecha: 2026-12-16
Método: skill `replica-recon` (Jakeschincariol/replica-skill), estilo cuarto limpio. Solo funciones y flujos; nada de código, marca, textos ni logotipos de CondoVive.

## Límites de esta investigación (léase primero)

- La red de esta sesión bloquea apps.apple.com, play.google.com, condovive.com, ayuda.condovive.com y comparasoftware.com. **No leí ninguna página completa.** Todo sale de los fragmentos que devuelve el buscador.
- No hay capturas de pantalla ni recorrido por una cuenta real. Las pantallas de abajo se **infieren** de las funciones descritas, no de verlas.
- Para subir la confianza: que el usuario recorra su propia cuenta de CondoVive (si la tiene) y guarde capturas en `replica/screens/`, solo como referencia.

## Fuentes

| # | fuente | URL | notas |
| --- | --- | --- | --- |
| 1 | App Store (residentes, MX) | https://apps.apple.com/mx/app/condovive/id1213122574 | lista de funciones; 1.7/5 (MX), 2.1/5 con 9 calif. en otra ficha |
| 2 | App Store (admin) | https://apps.apple.com/mx/app/condovive-admin/id1599585882 | existe app de admin; 2 calificaciones, muestra no representativa |
| 3 | Google Play | https://play.google.com/store/apps/details?id=com.ionicframework.condoviveapp | 3.2/5, 460 reseñas, +100 mil descargas; hecha con Ionic |
| 4 | ComparaSoftware | https://www.comparasoftware.com/condovive | funciones de admin; una sola reseña (2019) |
| 5 | Centro de ayuda: Finanzas | https://ayuda.condovive.com/es/category/finanzas-1kxjwrn/ | |
| 6 | Ayuda: Morosidad | https://ayuda.condovive.com/es/article/ajustes-cuenta-morosidad-nuevo-795ahz/ | desde qué mes se es moroso; recargos automáticos |
| 7 | Ayuda: envío masivo de estados de cuenta | https://ayuda.condovive.com/es/article/estados-de-cuenta-envio-masivos-810723/ | a todos o solo a deudores |
| 8 | Ayuda: CondoPay | https://ayuda.condovive.com/es/article/condopay-card-preguntas-frecuentes-lrv5k3/ | pago con tarjeta; solo cuotas completas, sin abonos parciales |
| 9 | CondoAcademy | https://condoacademy.condovive.com/courses/new-course | guardias, perfiles de visita, rutas de acceso; reportes de ingresos, egresos, morosidad, bitácora de acceso |
| 10 | Tablero de ideas (roadmap) | https://roadmap.condovive.com/b/l7ml5nv5/ideas-de-mejora-condovive | peticiones de usuarios 2020–2022: lo que falta o duele |

## Ciclo central

El administrador carga cuotas, el residente ve cuánto debe y paga (o sube su comprobante), y el administrador lo concilia. Todo lo demás (avisos, reservas, tickets) es secundario frente a esto.

## Pantallas (inferidas)

Residente (móvil):

| ID | pantalla | cómo se llega | propósito | componentes clave | estados |
| --- | --- | --- | --- | --- | --- |
| S01 | Inicio de sesión | abrir app | entrar con credenciales que da el admin | formulario, recuperar contraseña | error, cargando |
| S02 | Inicio | tras login | resumen: saldo, avisos recientes, accesos rápidos | tarjetas, lista | vacío, al corriente, moroso |
| S03 | Estado de cuenta | Inicio > saldo | cargos, pagos, saldo, recargos | tabla de movimientos | al corriente, con adeudo |
| S04 | Subir comprobante | S03 > pagar | registrar pago con foto/PDF | selector de archivo, monto, fecha, referencia | enviado, rechazado, aprobado |
| S05 | Pago con tarjeta | S03 > pagar en línea | pagar cuota completa | pasarela | éxito, fallo |
| S06 | Avisos | menú | noticias del admin | lista, detalle, confirmación de lectura | vacío, sin leer |
| S07 | Reservas | menú | apartar área común | calendario, horarios, reglas | sin cupo, confirmada, cancelada |
| S08 | Tickets | menú | quejas, sugerencias, mantenimiento | formulario con fotos, hilo de respuestas | abierto, en proceso, cerrado |
| S09 | Encuestas y votaciones | menú / aviso | votar | opciones, resultado | abierta, votada, cerrada |
| S10 | Visitas | menú | registrar visita y generar QR | formulario, QR, compartir | vigente, usada, vencida |

Administrador (web):

| ID | pantalla | propósito |
| --- | --- | --- |
| S20 | Panel | ingresos del mes, morosidad, tickets abiertos |
| S21 | Unidades y residentes | alta de unidades, propietarios, inquilinos, invitar acceso |
| S22 | Cuotas y cargos | cuota ordinaria recurrente, extraordinarias, recargos |
| S23 | Pagos por validar | aprobar o rechazar comprobantes |
| S24 | Egresos | registrar gastos con factura |
| S25 | Reportes | ingresos, egresos, morosidad, bitácora de acceso; exportar |
| S26 | Envío masivo de estados de cuenta | a todos o solo a deudores |
| S27 | Avisos | publicar, ver quién leyó |
| S28 | Áreas comunes | reglas, horarios, aprobar reservas |
| S29 | Tickets | asignar, responder, cerrar |
| S30 | Encuestas | crear, cerrar, ver resultados |
| S31 | Ajustes | morosidad, recargos, datos bancarios, roles |

Guardia (caseta): S40 escanear QR y registrar entrada/salida; S41 bitácora del día.

## Flujos

```
F01 Residente paga con transferencia
    S02 -> S03 -> S04 (sube comprobante) ... admin S23 aprueba -> S03 actualizado
    clics del camino feliz: ~5 del residente + 2 del admin
    borde: monto distinto a la cuota, pago de varios meses, comprobante ilegible, pago duplicado

F02 Admin emite cuotas del mes
    S22 (cuota recurrente) -> cargos creados por unidad -> S26 envío masivo
    borde: unidad exenta, recargo por mora, cuota extraordinaria a solo algunas unidades

F03 Residente reserva el salón
    S07 -> elegir fecha/hora -> confirmar -> (admin S28 aprueba si se requiere)
    borde: choque de horarios, moroso sin derecho a reservar, cancelación

F04 Residente abre ticket de mantenimiento
    S08 -> descripción + fotos -> admin S29 responde -> cerrado
    borde: video (falla reportada en el original), ticket sin respuesta

F05 Admin publica aviso
    S27 -> publicar -> notificación -> S06 -> confirmación de lectura

F06 Votación
    S30 crea -> S09 vota (1 voto por unidad) -> resultados

F07 Visita con QR
    S10 genera QR -> comparte por WhatsApp -> S40 guardia escanea -> bitácora
    borde: QR vencido, QR reutilizado, visita sin QR
```

## Componentes

| componente | variantes | estados | usado en |
| --- | --- | --- | --- |
| Botón | primario, secundario, peligro | normal, deshabilitado, cargando | todas |
| Tarjeta de saldo | al corriente, adeudo | — | S02, S03 |
| Tabla de movimientos | cargo, pago, recargo | — | S03, S25 |
| Subida de archivo | imagen, PDF | subiendo, error | S04, S08, S24 |
| Calendario | mes, día | libre, ocupado, bloqueado | S07, S28 |
| Insignia de estado | pendiente, aprobado, rechazado, abierto, cerrado | — | S04, S08, S23, S29 |
| Lista con no leídos | — | vacío | S06, S08 |
| QR | — | vigente, vencido | S10, S40 |

## Modelo de datos inferido

```
Condominio   id, nombre, datos_bancarios, dia_corte, meses_para_moroso, recargo_pct
             evidencia: fuentes 6, 7, roadmap "referencia por unidad"  confianza: media

Unidad       id, numero, torre, indiviso_pct, referencia_pago
             evidencia: estados de cuenta por unidad, roadmap  confianza: alta

Persona      id, nombre, email, telefono, rol (admin | residente | guardia | comite)
UnidadPersona unidad_id, persona_id, tipo (propietario | inquilino)
             evidencia: login de residentes, CondoAcademy (guardias)  confianza: alta

Cargo        id, unidad_id, concepto, periodo, monto, vence_el, tipo (ordinaria | extraordinaria | recargo | multa)
             evidencia: estado de cuenta, morosidad, recargos  confianza: alta

Pago         id, unidad_id, monto, fecha, metodo (transferencia | tarjeta | efectivo), referencia,
             comprobante_url, estado (pendiente | aprobado | rechazado), revisado_por
Aplicacion   pago_id, cargo_id, monto      (qué cargo cubre cada pago)
             evidencia: subir comprobante, CondoPay, roadmap "varias formas de pago"  confianza: alta / guess (Aplicacion)

Egreso       id, concepto, proveedor, monto, fecha, factura_url, categoria
             evidencia: reporte de egresos  confianza: alta

Aviso        id, titulo, cuerpo, publicado_el, adjuntos
LecturaAviso aviso_id, persona_id, leido_el
             evidencia: "confirmación de lectura"  confianza: alta

AreaComun    id, nombre, reglas, horario, requiere_aprobacion, costo
Reserva      id, area_id, unidad_id, inicio, fin, estado
             evidencia: reservas  confianza: alta

Ticket       id, unidad_id, categoria, descripcion, estado, asignado_a
TicketMensaje ticket_id, autor_id, texto, adjuntos
             evidencia: tickets con fotos  confianza: alta

Encuesta     id, pregunta, opciones, cierra_el, un_voto_por (unidad | persona)
Voto         encuesta_id, unidad_id, opcion
             evidencia: votaciones  confianza: media (regla de voto = guess)

Visita       id, unidad_id, nombre_visitante, valida_desde, valida_hasta, codigo_qr, usada_el
Acceso       id, visita_id, guardia_id, entrada, salida
             evidencia: QR, bitácora de acceso, CondoAcademy  confianza: media
```

Relaciones: Condominio 1-n Unidad; Unidad n-n Persona; Unidad 1-n Cargo, Pago, Reserva, Ticket, Visita; Pago n-n Cargo vía Aplicacion.

## Lo que más le piden al original (tablero de ideas, 2020–2022)

Útil para `replica-entrepreneur`. Son peticiones, no quejas medidas; no hay conteo de votos.

- Recordatorios de pago automáticos.
- Calendario único con las reservas de todas las áreas.
- Control de sanciones y multas.
- Que el residente vea ingresos y egresos desde el celular (transparencia).
- Subir comprobantes en PDF y descargarlos todos de una vez.
- Referencia de pago propia por unidad y datos bancarios en el estado de cuenta.
- Más de una forma de pago en un mismo cobro.
- Bitácora de mantenimiento preventivo (elevador, bombas, extintores) con alertas.
- Aviso de paquetería, mensajería residente-admin, catálogo de proveedores.

Reseñas de Google Play (fragmentos): "llena de errores"; los tickets no aceptan video.

## Fuera de alcance

- Marca blanca y gestión de muchos condominios: sirven a quien vende el servicio, no a un solo condominio.
- Facturación electrónica (CFDI): requiere un proveedor autorizado del SAT; se evalúa aparte.
- Tarjeta CondoPay y su red de pagos: es un acuerdo comercial, no una función. Sustituto: pasarela propia (Mercado Pago, Stripe o Conekta) si de verdad hace falta.
- Datos de CondoVive y de sus usuarios.

## Tamaño

Pantallas ~23, flujos 7, entidades 17. Partes difíciles: (1) conciliación de pagos con cargos (pagos parciales, adelantados, recargos), (2) permisos por rol y que nadie vea datos de otra unidad, (3) QR de visitas con guardia, solo si hay caseta.

Tamaño: **M** (unas semanas) para el ciclo central + avisos + reservas + tickets. QR con guardia y pagos con tarjeta lo suben a M-L.
