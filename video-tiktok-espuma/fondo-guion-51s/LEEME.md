# Fondo animado del guion final (53 s)

- `fondo-53s-pantalla-dividida.mp4`: video vertical de 1080 × 1920, 30 fps, 53 s, con efectos de sonido. La mitad superior es la animación; la inferior, un fondo fijo de laboratorio para ti, separado por una franja con espuma.
- `fondo-inferior-fijo.png`: el fondo de la mitad inferior en imagen (1080 × 960), por si lo prefieres como capa aparte en el editor.
- `audio/efectos.wav`: solo los efectos (48 kHz, pico a −6 dBFS), para que en el editor los subas o bajes por debajo de tu voz.
- `audio/sfx.py`: genera los efectos. Todos son sintetizados; no hay muestras ni música de terceros.
- `animacion.html`: el código de la animación. Ábrelo en el navegador para verla en bucle.

Toda la información queda entre y = 170 y y = 930, en la mitad superior. La franja divisoria está en y = 960. Debajo, el fondo es idéntico en todos los cuadros: pared de laboratorio, repisas a los lados con cilindro, matraz, tubos y termómetro, y una luz suave detrás de tu cabeza.

| Tiempo | Guion | Animación | Sonido |
|---|---|---|---|
| 0–4 s | ¿Tu orina hace espuma? Fíjate también en cuánto dura. | Taza de baño con mucha espuma que burbujea; reloj y "¿cuánto dura?" | Burbujeo, pop, tic-tac |
| 4–10 s | Lo medimos en un estudio que acabamos de publicar, con 85 muestras de orina de 24 horas. | Tarjeta del artículo con la cita y "recién publicado"; después, frasco de 24 h y contador hasta 85 | Barrido de aire, sello, llenado, conteo y campanita |
| 10–13 s | En el laboratorio, en condiciones muy controladas, | "En el laboratorio", "método Ross-Miles modificado", tres controles | Pops con campanita |
| 13–16 s | calentamos la orina a unos 40 grados, | Matraz con vapor; termómetro que sube a ≈ 40 °C | Hervor suave, tono que sube, campanita |
| 16–20 s | la dejamos caer desde una altura fija en un cilindro con agua | Embudo, flecha de "altura fija", chorro y espuma | Chorro de líquido y espuma |
| 20–24 s | y medimos la espuma al momento y a los 10 minutos. | Reloj de "al momento" a 10 min; la espuma baja frente a "al inicio" | Tic-tac rápido, burbujas que revientan, campanita |
| 24–31 s | La espuma que seguía ahí a los 10 minutos fue la que más se relacionó con la proteína. | Espuma de 10 min ↔ tubo de proteína; barras de relación | Barridos de aire, tono que sube, campanita en "la más alta" |
| 31–35 s | Las orinas con mucha proteína hicieron la mayor espuma. | Cuatro cilindros con espuma creciente | Espuma, más intensa en cada cilindro |
| 35–44 s | Es un estudio de laboratorio y observacional: vimos que la espuma y la proteína van de la mano, pero la espuma no sustituye al examen. | "Van de la mano"; después, cilindro ≠ tubo de laboratorio | Cierre de cremallera, campana, zumbido de "no", campanita |
| 44–53 s | Si ves espuma que no se va, o si tienes diabetes o presión alta, pide un examen de orina que mida las proteínas. | "Pide el examen si…" con tres renglones; después, la hoja "Examen de orina: Proteínas ✓" y la cita | Pop por renglón, acorde final |

## De dónde salen los datos de las gráficas

- **Barras de relación:** son proporcionales a la ρ de Spearman a 20 cm: 0.52 al momento y 0.70 a los 10 min (sección 3.3). Empiezan en cero.
- **Cuatro cilindros:** la espuma de cada uno es proporcional a la mediana de la Figura 2D (20 cm, 10 min): ≈ 0.7, 0.7, 2.9 y 5.2 cm³.
- **Descenso de la espuma a los 10 min:** 45 %. El artículo reporta 42 % a 20 cm (3.93 → 2.27 cm³).
