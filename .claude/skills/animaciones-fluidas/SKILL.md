---
name: "animaciones-fluidas"
description: "Úsala siempre que Claude anime algo (UI web, CSS/JS, SVG, canvas, video o motion graphics) para que el movimiento se vea fluido, natural y agradable, no robótico."
---

# Animaciones fluidas y agradables

Objetivo: que todo lo que se mueva se sienta físico, con intención y suave a la vista. Una animación buena casi no se nota: se siente rápida, natural y clara. Una mala se ve lineal, lenta, tiesa o se traba.

Antes de animar, pregúntate: ¿esta animación ayuda (orienta, da feedback, explica) o solo estorba? Si estorba, no la pongas.

Si es un **video animado**, la sección 10 es obligatoria: es nuestro estilo base.

## 1. Flujo de trabajo

1. Define el tipo de pieza: UI interactiva (botones, modales, menús), pieza ilustrativa o de presentación (hero, explicador), o video/motion graphics (se renderiza cuadro por cuadro).
2. Escribe un mini guion de movimiento: qué entra, en qué orden, con qué duración y curva. Una línea por elemento. En video, agrega qué hace la cámara en cada escena.
3. Define tokens de movimiento (duraciones y curvas) y úsalos en todo el proyecto. La consistencia es la mitad de la fluidez.
4. Implementa usando solo transform y opacity siempre que se pueda.
5. Revisa: genera capturas en varios momentos (o una hoja de contacto de frames) y míralas antes de entregar. Corrige con la lista de errores típicos (sección 9) y la lista final (sección 12).

## 2. Duraciones (lo que más importa)

El timing pesa más que la curva. Valores de partida:

| Uso | Duración |
|---|---|
| Feedback inmediato (hover, press, toggle) | 100–150 ms |
| Elementos pequeños (botones, tooltips, chips) | 150–250 ms |
| Modales, dropdowns, drawers, paneles | 250–300 ms (salida ~20–30% más corta que la entrada) |
| Transiciones de pantalla o cambios grandes | 300–500 ms |
| Rebotes, elásticos, ilustrativo | 600–1200 ms |
| Video: entrada de un elemento con rebote | 500–800 ms |
| Video: movimiento de cámara | 1.5–4 s (push-in de fondo: toda la escena) |
| Video: hold de lectura | mínimo 1.5–3 s según el texto |

Reglas:
- En UI casi nada pasa de 300 ms. Si se siente lento, recorta primero la duración, no cambies la curva.
- Más distancia o más tamaño = un poco más de tiempo, pero no proporcional.
- Las salidas son más rápidas que las entradas: lo que se va ya no importa.
- Animaciones que el usuario repite cientos de veces (teclado, menús frecuentes) deben ser muy cortas o no existir.

## 3. Curvas de easing

Nunca uses `linear` para movimiento (solo para rotaciones continuas, loaders o barras de progreso constantes). Tampoco te quedes con el `ease` por defecto de CSS: se ve genérico.

Tokens recomendados (CSS):

```css
:root {
  /* Entradas y respuesta a interacción: arranca rápido, frena suave */
  --ease-out-quart: cubic-bezier(0.25, 1, 0.5, 1);   /* default recomendado */
  --ease-out-quint: cubic-bezier(0.22, 1, 0.36, 1);  /* más dramático */
  --ease-out-expo:  cubic-bezier(0.16, 1, 0.3, 1);   /* muy decidido */

  /* Cosas que se mueven de un lugar a otro dentro de pantalla */
  --ease-in-out-quart: cubic-bezier(0.76, 0, 0.24, 1);
  --ease-in-out-cubic: cubic-bezier(0.65, 0, 0.35, 1);

  /* Salidas (se va y acelera) */
  --ease-in-quart: cubic-bezier(0.5, 0, 0.75, 0);

  /* Rebote pequeño al final (overshoot) */
  --ease-out-back: cubic-bezier(0.34, 1.56, 0.64, 1);

  --dur-xs: 120ms; --dur-sm: 200ms; --dur-md: 300ms; --dur-lg: 450ms;
}
```

Cuándo usar cada una:
- **ease-out**: lo que aparece o responde al usuario. Se siente rápido y suave a la vez. Es la opción por defecto en UI.
- **ease-out con rebote pequeño (back o settle)**: entradas en video (es el default ahí, ver 10.2) y detalles con carácter en UI (un ícono, un badge).
- **ease-in-out**: algo que ya está en pantalla y se mueve a otra posición; también la cámara.
- **ease-in**: solo para salidas. Nunca para entradas (se siente lento al principio).

La aceleración y desaceleración asimétricas se ven más naturales que una curva simétrica.

## 4. Springs (resortes)

Para cosas interactivas (arrastrar, soltar, toggles, cosas que se pueden interrumpir) usa springs: tienen inercia y responden bien si el usuario cambia de opinión a mitad de la animación.

- **stiffness** (rigidez): más alto = más rápido. Rango típico de UI: 100–400.
- **damping** (amortiguación): más alto = menos rebote.
- **mass**: más alto = más pesado y lento.
- Amortiguación crítica (sin rebote): `damping = 2 * sqrt(stiffness * mass)`.

Presets de partida (mass 1):

| Sensación | stiffness | damping |
|---|---|---|
| Firme, sin rebote (UI seria) | 300 | 30 |
| Ágil con un leve rebote (botones, modales, entradas en video) | 400 | 25–28 |
| Suave y natural | 170 | 26 |
| Juguetón, rebota | 200–300 | 10–15 |
| Pesado, deliberado | 60 | 20 (mass 2) |

En Motion (motion.dev / framer-motion) también sirve `{ type: "spring", visualDuration: 0.35, bounce: 0.1–0.2 }`. Para UI normal, bounce bajo (0–0.15); en video, 0.15–0.25 para entradas.

Spring a mano (JS, sin librerías), útil para canvas:

```js
function springStep(s, target, dt, k = 170, c = 26, m = 1) {
  const a = (-k * (s.x - target) - c * s.v) / m;
  s.v += a * dt;
  s.x += s.v * dt;
  return s;
}
```

En video, simula el spring con un dt fijo (1/fps o subdividido) para que el resultado sea determinista.

## 5. Coreografía: cómo se mueven varios elementos

- **Stagger**: cuando entran varios elementos (lista, tarjetas, letras), escalónalos 30–80 ms entre sí. Mismo easing y misma duración para todos. Pon un tope total (ver 10.4).
- **Orden con sentido**: de arriba a abajo, de izquierda a derecha, o desde el punto de acción.
- **Un protagonista a la vez**: solo una cosa importante en movimiento; lo demás acompaña con movimientos más chicos.
- **Origen coherente**: un menú crece desde el botón que lo abrió (`transform-origin` en ese punto). Un modal aparece con `scale(0.96) → 1` + fade, no desde `scale(0)`.
- **Distancias cortas**: para entradas en UI basta un desplazamiento de 8–24 px con fade; en video, 20–60 px.
- **Superposición**: deja que una animación empiece antes de que termine la anterior (overlap de 20–40%). Las secuencias estrictamente una-tras-otra se sienten tiesas (ver 10.3).

## 6. Principios clásicos de animación (Disney) aplicados

Aplica estos cuando la pieza sea ilustrativa, de personaje o de motion graphics (en UI, solo los primeros):

1. **Slow in / slow out** → easing; nada arranca ni frena de golpe.
2. **Timing y spacing** → cuántos cuadros y cómo se reparten; define peso y carácter.
3. **Anticipación** → un pequeño movimiento contrario antes del principal (retroceder 2–4 px o encogerse un poco antes de saltar).
4. **Follow through y overlapping action** → partes que siguen moviéndose un poco después de que el cuerpo principal se detiene (ver 10.3).
5. **Arcos** → los objetos naturales viajan en curva, no en línea recta. Anima x e y con curvas distintas o usa trayectorias.
6. **Squash & stretch** → aplasta y estira conservando el volumen (si scaleY sube, scaleX baja). Úsalo poco y sutil.
7. **Acción secundaria** → detalles que refuerzan la principal (una sombra que se encoge cuando algo sube).
8. **Exageración** → un poco más de lo real se lee mejor, sin caricaturizar.
9. **Staging** → que se entienda qué mirar: contraste, espacio, un foco.
10. **Moving hold** → un personaje u objeto en pausa nunca se congela del todo (ver 10.8).
11. **Appeal** → el diseño estático tiene que ser bueno primero; el movimiento no salva un mal diseño.

## 7. Rendimiento (que no se trabe)

- Anima solo **transform** (translate, scale, rotate) y **opacity**. El navegador las resuelve en el compositor (GPU) sin recalcular layout ni repintar.
- Evita animar width, height, top, left, margin, padding, box-shadow grande, filter: blur grande. Alternativas:
  - Mover → `transform: translate`.
  - Cambiar tamaño → `scale` (o técnica FLIP).
  - Sombra que crece → anima la opacity de un pseudo-elemento que ya tiene la sombra.
  - Altura de acordeón → `grid-template-rows: 0fr → 1fr`, o FLIP.
- `will-change: transform, opacity` solo en elementos que de verdad van a animarse.
- En JS en vivo usa `requestAnimationFrame` y calcula el progreso con el tiempo real (delta time). En video renderizado, usa el número de frame (sección 11).
- No leas layout (getBoundingClientRect, offsetHeight) dentro del loop de animación.
- Meta en vivo: 60 fps estables (16.7 ms por cuadro). La constancia importa más que los picos.
- Prefiere CSS transitions / Web Animations API para cosas simples; Motion o GSAP para timelines complejas, springs o scroll.

## 8. Accesibilidad e interacción (UI)

- Respeta siempre `prefers-reduced-motion`: cambia desplazamientos y escalas por un fade corto, o quítalos.

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

- Las animaciones deben ser **interrumpibles**: si el usuario hace clic otra vez a mitad del movimiento, la animación sale desde donde está, sin saltos.
- Nunca bloquees la interacción esperando a que termine una animación.
- Nada parpadeante más de 3 veces por segundo.

## 9. Errores típicos (revisar siempre)

- **Se ve robótico**: easing lineal o `ease` por defecto. → Usa ease-out quart/quint, back con rebote pequeño o springs.
- **Va lento / pesado**: duraciones de 500 ms+ en UI. → Baja a 150–300 ms.
- **Todo aparece al mismo tiempo**: → stagger y orden lógico.
- **Todas las propiedades arrancan y frenan juntas**: → keyframes superpuestos (10.3).
- **Rebote exagerado**: → overshoot pequeño (s 1.0–1.4); la cámara y las salidas nunca rebotan.
- **Entra desde scale(0) o desde muy lejos**: → scale 0.9–0.98 y distancias cortas.
- **Se traba (jank)**: animar width/top/box-shadow, o muchos elementos con blur. → transform y opacity.
- **Movimientos rápidos que se ven a saltos en video**: → motion blur (10.5).
- **Escena plana y sin profundidad**: → cámara + parallax (10.6 y 10.7).
- **Cuadro congelado durante una pausa**: → micro movimiento (10.8).
- **Micro movimiento que tiembla**: valores aleatorios por frame. → Ruido suave con senos.
- **Salto al final o al inicio**: el último frame no coincide con el estado real. → Revisa el último frame.
- **Inconsistente**: cada elemento con su propia duración y curva. → Tokens.
- **Movimiento sin propósito**: decorar por decorar. → Quítalo.
- **Texto que se mueve mientras se tiene que leer**: → Que se asiente rápido y solo tenga micro movimiento mínimo.
- **Parpadeo (flash) al cargar**: el elemento aparece en su estado final y luego salta al inicial. → Define el estado inicial antes de que corra el JS.

## 10. Técnicas para videos animados (obligatorias en cada video)

En todo video animado aplica estas técnicas juntas: easing con rebote pequeño, keyframes superpuestos, entradas escalonadas, motion blur, movimiento de cámara, parallax y micro movimiento en las pausas.

### 10.1 Utilidades base (JS, deterministas)

Todo se calcula a partir del tiempo del frame (`t = frame / fps`), nunca del reloj real.

```js
const clamp01 = t => Math.min(1, Math.max(0, t));
const lerp = (a, b, p) => a + (b - a) * p;
const easeOutQuart   = t => 1 - Math.pow(1 - t, 4);
const easeOutExpo    = t => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeInQuart    = t => t * t * t * t;
// Ease-out con rebote pequeño al final (overshoot). s controla cuánto se pasa.
const easeOutBack = (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
// Asentamiento tipo resorte: llega, se pasa un poco y se asienta.
// Ajusta k (amortiguación) y w (frecuencia) para que en t=1 ya esté prácticamente en 1.
const easeSettle = (t, k = 7, w = 12) => (t >= 1 ? 1 : 1 - Math.exp(-k * t) * Math.cos(w * t));

// Interpola una propiedad entre start y start+dur (segundos)
function tween(time, start, dur, from, to, ease = easeOutQuart) {
  return lerp(from, to, ease(clamp01((time - start) / dur)));
}
```

### 10.2 Curvas de easing con rebote pequeño al final

- Nada en el video se mueve con curva lineal, salvo rotaciones continuas o desplazamientos constantes de fondo.
- **Entradas por defecto: `easeOutBack` con rebote pequeño.** El elemento llega, se pasa apenas y se asienta. Así se siente vivo y con peso.
  - Con `s = 1.70158` (el valor clásico) se pasa ~10 %. Para nuestro estilo usa `s` entre 1.0 y 1.4: se nota, pero no es caricatura.
  - Alternativa más orgánica: `easeSettle`, o un spring con bounce de 0.15 a 0.25.
- **Movimientos dentro de la escena** (de un lugar a otro): `easeInOutCubic`, o back muy leve si es un objeto que "aterriza".
- **Salidas**: `easeInQuart`, más cortas que la entrada (0.25 a 0.4 s) y **sin rebote**.
- **Cámara**: siempre ease-in-out (ver 10.6), nunca con rebote.
- El rebote va en posición, escala o rotación. La opacidad nunca rebota: usa ease-out normal para el fade.

### 10.3 Keyframes superpuestos (overlapping action)

Si todas las propiedades empiezan y terminan juntas, la animación se ve tiesa y de plantilla. Desfásalas:

- **Dentro de un elemento:** la opacidad entra primero y rápido (termina al ~40 % del movimiento); luego la posición; la escala empieza 2 a 4 frames después de la posición; la rotación es la última en asentarse.
- **Entre acciones:** la siguiente acción empieza cuando la anterior va al 60–80 % (overlap de 20 a 40 %). Nunca esperes a que todo se detenga para arrancar lo siguiente.
- **Follow through:** las partes secundarias (sombra, subrayado, ícono pequeño, partículas) terminan 3 a 8 frames después que el cuerpo principal.

```js
// Ejemplo: tarjeta que entra con propiedades desfasadas
const T = 1.0; // inicio en segundos
const opacity = tween(t, T,        0.25, 0, 1, easeOutQuart);
const y       = tween(t, T,        0.6,  40, 0, p => easeOutBack(p, 1.2));
const scale   = tween(t, T + 0.07, 0.6,  0.92, 1, p => easeOutBack(p, 1.3));
const rot     = tween(t, T + 0.1,  0.7,  -3, 0, easeSettle);
```

### 10.4 Movimiento escalonado y entradas escalonadas

- **Todo grupo de elementos entra escalonado**: listas, íconos, palabras de un título, barras de una gráfica, piezas de un objeto.
- El desfase entre elementos va de 0.04 a 0.08 s (2 a 5 frames a 60 fps). Todos usan la misma curva y la misma duración.
- Para títulos, escalona por palabra (0.06 a 0.1 s) o por letra (0.02 a 0.035 s), con desplazamiento de 20 a 40 px desde abajo, fade y rebote pequeño.
- **Orden:** sigue la lectura (izquierda a derecha, arriba a abajo), sale desde el centro hacia afuera o desde el punto de acción. Para grupos grandes, un orden aleatorio con semilla fija se ve orgánico.
- **Tope:** el grupo completo no debe tardar más de ~0.8 s. Si hay muchos elementos, reduce el desfase.
- Las salidas también se escalonan, pero más rápido (la mitad del desfase) y casi siempre en orden inverso.

```js
items.forEach((it, i) => {
  const start = T0 + i * 0.06;
  it.y     = tween(t, start, 0.6, 30, 0, p => easeOutBack(p, 1.2));
  it.alpha = tween(t, start, 0.25, 0, 1);
});
```

### 10.5 Motion blur

Hace que los movimientos rápidos se vean suaves en vez de estroboscópicos. Es el detalle que más "look profesional" da.

- Imita un obturador de 180°: el desenfoque cubre la mitad del intervalo entre frames. A 30 fps eso equivale a una exposición de 1/60 s. No llegues a 360° salvo como efecto.
- **Método recomendado (acumulación de subframes):** por cada frame, renderiza N subframes repartidos dentro del obturador y promédialos. Usa N entre 8 y 16.

```js
// drawScene(t) debe devolver un canvas con la escena dibujada en el tiempo t
function renderFrameWithBlur(ctx, frame, fps, drawScene, N = 10, shutter = 0.5) {
  const acc = new OffscreenCanvas(ctx.canvas.width, ctx.canvas.height);
  const actx = acc.getContext('2d');
  for (let i = 0; i < N; i++) {
    const off = (i / (N - 1) - 0.5) * shutter;  // subframes centrados en el frame
    actx.globalAlpha = 1 / (i + 1);             // promedio progresivo exacto
    actx.drawImage(drawScene((frame + off) / fps), 0, 0);
  }
  ctx.drawImage(acc, 0, 0);
}
```

- **Alternativa con ffmpeg:** renderiza a 4× los fps finales (por ejemplo, 240 para 60) y mezcla: `ffmpeg -framerate 240 -i f/%05d.png -vf "tmix=frames=2,fps=60" ...`. Mezclar 2 de cada 4 frames se acerca a 180°.
- **Barato (2D):** para un objeto que se mueve rápido en una dirección, dibuja 4 a 6 copias detrás de él a lo largo de la trayectoria del frame, con opacidad decreciente.
- Aplícalo donde hay velocidad: entradas rápidas, whip pans, giros. Si el render es pesado, activa los subframes solo en los tramos rápidos.
- Gracias al easing, el inicio y el final de cada movimiento casi no tendrán blur, y así debe ser.

### 10.6 Movimiento de cámara

Una cámara virtual que se mueve, aunque sea poco, hace que una escena 2D se sienta cinematográfica.

- Implementa la cámara como **una transformación aplicada a toda la escena**, nunca moviendo cada elemento a mano:

```js
function applyCamera(ctx, cam, W, H) {
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.rotate(cam.roll);           // en radianes, muy poco (±0.5–1.5°)
  ctx.translate(-cam.x, -cam.y);
}
```

- **Movimientos útiles:**
  - **Push-in lento:** zoom de 1.0 a 1.05–1.12 a lo largo de toda la escena (3 a 6 s). Es el que más se usa y siempre funciona.
  - **Pan / tilt:** desplazamiento lateral o vertical para revelar algo o seguir una acción.
  - **Zoom hacia un detalle:** para enfocar una pieza, en 1 a 2 s con `easeInOutCubic`.
  - **Whip pan:** transición muy rápida (0.25 a 0.4 s) entre escenas, con motion blur fuerte. El corte se esconde en el punto de máximo blur.
  - **Roll leve:** rotar 0.5 a 1.5° durante un push le da dinamismo.
- **Reglas:**
  - La cámara siempre se mueve con ease-in-out, más lento que los elementos (1.5 a 4 s por movimiento) y nunca con rebote.
  - La cámara sigue la acción con un ligero retraso: suaviza su objetivo con un spring o con `cam.x += (target.x - cam.x) * 0.08` por frame (con fps fijo es determinista).
  - Un solo movimiento de cámara fuerte a la vez. No combines un zoom fuerte con un pan fuerte.
  - Deja margen: dibuja los fondos 10–20 % más grandes que el cuadro para que no se vean bordes al moverse.
  - En 3D (three.js) usa una PerspectiveCamera real: la profundidad y el parallax salen solos.

### 10.7 Parallax

Capas a distintas profundidades que se mueven a distintas velocidades cuando la cámara se mueve. Así una escena plana se siente con volumen.

- Organiza la escena en 3 a 5 capas: fondo lejano, fondo, plano medio (protagonista), primer plano y, si quieres, partículas frente a cámara.
- Cada capa tiene un factor de profundidad que multiplica el movimiento de la cámara:
  - fondo lejano 0.1–0.3 · fondo 0.4–0.6 · plano medio 1.0 · primer plano 1.2–1.6.

```js
// Sin applyCamera global: cada capa recibe la cámara escalada por su profundidad
layers.forEach(L => {
  ctx.save();
  ctx.translate(W / 2, H / 2);
  const z = 1 + (cam.zoom - 1) * L.depth;   // el zoom afecta más a lo cercano
  ctx.scale(z, z);
  ctx.rotate(cam.roll);
  ctx.translate(-cam.x * L.depth, -cam.y * L.depth);
  L.draw(ctx, t);
  ctx.restore();
});
```

- Refuerza la profundidad: las capas lejanas van más pequeñas, menos saturadas, más claras o con un leve desenfoque. El primer plano puede ir ligeramente desenfocado y más oscuro.
- El parallax necesita movimiento de cámara (aunque sea el push-in lento o la deriva de 10.8) para notarse.
- Mantén el factor del primer plano moderado: si pasa de ~1.6, marea.

### 10.8 Micro movimiento constante en las pausas

Cuando el video está en una pausa (un hold: el título ya entró, la escena se está leyendo y no hay acción principal), **nada se queda completamente congelado**. Un cuadro totalmente estático se siente muerto y hace que la gente se vaya.

- **Deriva de cámara:** sigue un push-in muy lento (1 a 3 % de zoom durante el hold) o un pan de pocos píxeles. Con el parallax, eso solo ya da vida.
- **Flotación de elementos:** desplazamiento suave de ±2 a 6 px con ciclos de 3 a 6 s. Cada elemento lleva una fase distinta para que no se muevan en bloque.
- **Respiración:** la escala oscila entre 1 ± 0.005 y 1 ± 0.015 en ciclos de 3 a 5 s.
- **Rotación leve:** de ±0.3 a 1° en íconos u objetos (no en el texto largo).
- **Fondo vivo:** gradiente o luz que se desplaza lento y partículas que derivan.
- Usa ruido suave (suma de senos con frecuencias no múltiplas), **nunca valores aleatorios por frame**, porque eso tiembla.

```js
// Ruido suave y determinista para micro movimiento
const drift = (t, seed, amp = 4) =>
  amp * (0.6 * Math.sin(t * 1.3 + seed * 12.9) +
         0.3 * Math.sin(t * 0.71 + seed * 78.2) +
         0.1 * Math.sin(t * 2.17 + seed * 37.7));

// Activa el micro movimiento suavemente cuando termina la entrada (sin saltos)
const idleAmt = easeInOutCubic(clamp01((t - entradaFin) / 0.4));
el.y   += idleAmt * drift(t, el.seed, 4);
el.rot += idleAmt * drift(t, el.seed + 1, 0.6) * Math.PI / 180;
```

- Reglas:
  - El micro movimiento entra con una rampa de 0.3 a 0.5 s después de que el elemento se asentó, para que no se sume al rebote ni dé un salto.
  - Al texto que se está leyendo solo le toca lo mínimo: ±1 a 2 px o solo la deriva de cámara.
  - Debe ser casi imperceptible: si se nota como temblor, baja la amplitud a la mitad.
  - Si el video es un loop, ajusta los periodos para que el primer y el último frame coincidan.

### 10.9 Plantilla de escena (orden típico)

1. Fondo y capas de parallax ya presentes, con la deriva de cámara activa desde el frame 0.
2. Entra el protagonista con rebote pequeño y propiedades superpuestas (0.6 a 0.8 s).
3. Entran los elementos secundarios escalonados, empezando cuando el protagonista va al ~70 %.
4. Hold de lectura con micro movimiento (mínimo 1.5 a 3 s según el texto).
5. Movimiento de cámara o whip pan con motion blur hacia la siguiente escena, o salida escalonada rápida.

## 11. Video y motion graphics: render y exportación

- Haz la animación **determinista**: cada frame se calcula como función del número de frame (`t = frame / fps`), nunca del reloj real. Así el render sale idéntico y sin tirones.
- Usa 30 fps mínimo; 60 fps para movimiento rápido o pantallas. Mantén el fps constante.
- Define primero un **beat grid** o tiempos clave (en segundos) y amarra las acciones a esos tiempos; si hay música, a los golpes.
- Deja pausas de lectura: un texto necesita estar casi quieto ~0.25 s por cada 2–3 palabras como mínimo.
- Evita cruzar toda la pantalla en menos de ~0.3 s sin motion blur: se ve estroboscópico.
- Exporta con ffmpeg, por ejemplo: `ffmpeg -framerate 60 -i frames/%05d.png -c:v libx264 -preset veryfast -crf 18 -pix_fmt yuv420p out.mp4`.
- Antes de entregar, arma una hoja de contacto (un frame cada ~0.5 s en una cuadrícula) y revísala: composición, que nada se salga del cuadro, que no se vean bordes del fondo al mover la cámara, que el último frame se vea limpio.

## 12. Lista final antes de entregar

- [ ] Ninguna animación de movimiento usa `linear` ni el `ease` por defecto.
- [ ] Duraciones de UI entre 100 y 300 ms; salidas más cortas que entradas.
- [ ] Solo transform y opacity (o hay una razón clara para otra cosa).
- [ ] Stagger y orden lógico cuando hay varios elementos.
- [ ] Tokens de duración y easing consistentes.
- [ ] En UI: `prefers-reduced-motion` respetado e interrumpible donde hay interacción.
- [ ] Revisado visualmente (capturas en varios instantes u hoja de contacto), sin saltos al inicio ni al final.

Solo para videos:

- [ ] Las entradas usan easing con rebote pequeño (back con s de 1.0 a 1.4 o settle); las salidas y la cámara van sin rebote.
- [ ] Las propiedades de cada elemento están desfasadas (keyframes superpuestos) y las acciones se encadenan con un 20 a 40 % de overlap.
- [ ] Todo grupo entra escalonado, con un desfase de 0.04 a 0.08 s y un tope de ~0.8 s.
- [ ] Hay motion blur en los movimientos rápidos (subframes, shutter de 180°).
- [ ] Hay al menos un movimiento de cámara por escena, aunque sea el push-in lento.
- [ ] Hay parallax con 3 a 5 capas de profundidad.
- [ ] Nunca hay un cuadro totalmente congelado: las pausas tienen micro movimiento suave, sin temblor.