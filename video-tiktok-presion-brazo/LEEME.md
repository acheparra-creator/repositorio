# Fondo animado: ¿la presión se toma en el brazo izquierdo? (53 s)

- `fondo-53s-con-sonido.mp4`: video vertical de 1080 × 1920, 30 fps, 53 s, con efectos de sonido.
- `audio/efectos.wav`: solo los efectos (48 kHz, pico a −6 dBFS), para mezclarlos bajo tu voz en el editor.
- `audio/sfx.py`: genera los efectos. Todo es sintetizado; no hay muestras ni música de terceros.
- `animacion.html`: el código de la animación. Ábrelo en el navegador para verla en bucle.
- `guion.md`: guion aprobado y fuentes.

Pantalla dividida, igual que el video de la espuma: la animación va en la mitad superior (y = 170 a 930). En y = 960 hay una línea naranja con una onda de pulso arterial. La mitad inferior es un fondo **fijo**, sin movimiento en los 53 s: degradado azul con ondas de pulso tenues, un monitor con manguito a la izquierda y un corazón con estetoscopio a la derecha. El centro queda libre para tu cara.

| Tiempo | Guion | Animación | Sonido |
|---|---|---|---|
| 0–4 s | ¿La presión se toma siempre en el brazo izquierdo? | Persona con manguito en el brazo izquierdo, monitor que sube y "?" | Bombeo del manguito, pop, pitidos |
| 4–10 s | Es una creencia muy común, pero ninguna guía médica lo pide. | Globo «La presión siempre en el izquierdo»; tarjetas AHA/ACC 2025, ESH 2023 y NICE con ✗; "ninguna lo pide" | Barrido, pops, tres golpes con zumbido, campanita |
| 10–18 s | Las guías europea y británica recomiendan que, la primera vez, se mida en los dos brazos. | Manguito en ambos brazos, dos monitores (derecho 142, izquierdo 128); "Guías ESH 2023 · NICE" | Bombeo, conteo, doble pitido |
| 18–27 s | Una diferencia pequeña es normal. Si la presión alta difiere más de 10 a 15 puntos, se repite para confirmarla. | Escala de diferencia sistólica 0–25 mmHg; marcador en 4 ("normal") y luego en 18 ("más de 10 a 15"); ícono de repetir | Tics, campanita, alerta, barrido inverso |
| 27–36 s | Desde entonces, se usa siempre el brazo que marca más alto, sea el derecho o el izquierdo, porque refleja mejor tu presión real. | Monitor de 142 con "brazo alto"; cambia de lado y regresa; "refleja mejor tu presión real" ✓ | Campanita, dos barridos de cambio, acorde |
| 36–45 s | Una diferencia grande que se mantiene se asocia a más riesgo cardiovascular y puede indicar una arteria estrecha. | Corazón que late y barra de riesgo; arteria que se estrecha con placa | Latidos, tono que sube, flujo, golpe |
| 45–53 s | Así que averigua cuál es tu brazo "alto" y mide siempre en ese. Si la diferencia es grande, coméntalo con tu médico. | Persona con manguito en su brazo alto, monitor ✓; estetoscopio; fuentes | Bombeo, pitidos, pop, acorde final |

Las cifras de los monitores (142 y 128) son un ejemplo ilustrativo, no datos de un paciente. El brazo alto del ejemplo es el derecho a propósito, para contradecir el mito.

## Fuentes
- ESH 2023 (Mancia G et al. J Hypertens 2023): medir ambos brazos en la primera visita; diferencia >10 mmHg se confirma; usar el brazo más alto (Clase I, Nivel C).
- NICE NG136, rec. 1.1.9: si la diferencia es >15 mmHg, repetir; si persiste, medir en el brazo más alto.
- AHA/ACC 2025 (Hypertension 2025;82:e212–e316, doi:10.1161/HYP.0000000000000249): no menciona medir ambos brazos ni la diferencia entre brazos; solo un brazo descubierto, apoyado a la altura del corazón (Figura 3).
- Clark CE et al. Hypertension 2021;77:650–661, doi:10.1161/HYPERTENSIONAHA.120.15997 (INTERPRESS-IPD): la diferencia entre brazos se asocia a mortalidad y eventos cardiovasculares; proponen 10 mmHg como límite superior normal.

## Cómo regenerar
1. `python3 audio/sfx.py audio/efectos.wav`
2. Renderiza `animacion.html?render=1` llamando a `render(t)` cuadro por cuadro a 30 fps (por ejemplo, con Playwright) y une los PNG con el audio: `ffmpeg -framerate 30 -i f%05d.png -i audio/efectos.wav -c:v libx264 -pix_fmt yuv420p -crf 20 -c:a aac -b:a 192k -shortest fondo-53s-con-sonido.mp4`
