---
name: diseno-calido
description: "Guía de diseño visual y de movimiento para apps web móviles íntimas y personales (PWA de pareja, diario, familia, hábitos), aprendida construyendo \"Nosotros\". Úsala siempre que vayas a diseñar, rediseñar o pulir pantallas de una app web para teléfono: jerarquía visual, cuadrícula de 8, escala tipográfica, glassmorphism o vidrio en capas, neumorfismo, luz ambiental según la hora, portadas con foto a pantalla completa o parallax, animaciones al bajar con rebote, líneas de tiempo o galerías interactivas, o cuando el usuario diga \"que se vea más bonito\", \"más único\", \"más moderno\" o \"agrega animaciones\", aunque no nombre ninguna técnica."
---

# Diseño cálido para apps móviles personales

Esta guía junta lo que funcionó (y lo que se rompió) al diseñar una PWA privada de pareja en HTML/CSS/JS sin build. Sirve para cualquier app web pensada para el teléfono donde importa que se sienta cercana, viva y hecha a mano, sin perder claridad.

La idea central: **primero claridad, luego carácter**. Cada efecto (vidrio, relieve, rebote, profundidad) se pone encima de una base ordenada: tokens, jerarquía y medidas táctiles. Si la base está mal, los efectos lo empeoran.

## 1. Cómo trabajar

1. **Lee lo que ya existe** antes de tocar: hojas de estilo, orden de carga, animaciones que ya corren. Casi todos los errores vinieron de dos sistemas que se pisaban (ver §8).
2. **Para cambios grandes de forma, ofrece 2 o 3 ideas con un boceto en texto** (ASCII) y una recomendada. El usuario elige mejor viendo que leyendo. Ejemplo: para "la línea del tiempo, algo único" se ofrecieron *un camino serpenteante*, *un cielo de estrellas* y *fotos colgadas en un tendedero*; eligió el tendedero.
3. **Si piden quitar algo, revisa si en realidad sobra o solo no se entiende.** "El álbum ya no tiene sentido si está la historia" se resolvió explicando la diferencia (todas las fotos frente a los momentos importantes) y **conectándolos** con un botón ("Colgar en la Historia"), sin borrar nada.
4. **Un archivo de estilos por capa o por área**, cargados en orden: base → sistema de tokens → áreas → efectos → movimiento. Cada archivo nuevo solo sobrescribe lo suyo. Así se puede repartir el trabajo (incluso entre agentes, cada uno con su archivo) sin choques.
5. **Verifica con capturas en 3 teléfonos** (iPhone 13, iPhone SE, Pixel 7) y en varios momentos de una animación (0, 300, 600 ms…). El SE (375×667) es donde todo se desborda.
6. Antes de publicar: pruebas, revisa que la consola no tenga errores, sube la versión de la caché del service worker y confirma que el sitio en vivo ya sirve la nueva.

## 2. Base: tokens

Define todo como variables CSS y úsalas siempre. La consistencia es la mitad del "se ve profesional". Los valores exactos están en `references/tokens.css`.

- **Cuadrícula de 8**: espacios 8/16/24/32/40/48/64 (4 solo para ajustes finos dentro de un componente). Radios 8/16/24/pill.
- **Escala tipográfica**: 12 · 13 · 15 · 17 · 20 · 24 · 28 · 34 · 48. Cuerpo 15–17, un solo "héroe" grande por pantalla. Interlineado 1.15 para títulos, 1.3 compacto, 1.45 cuerpo. Números con `font-variant-numeric: tabular-nums`.
- **Tres tintas**: `--ink-1` (lo que se lee primero), `--ink-2` (apoyo, ~74%), `--ink-3` (lo que casi no importa, ~56%). La jerarquía sale del peso y del tono, no de meter más tamaños.

## 3. Jerarquía

- Una cosa protagonista por pantalla (en Inicio: el contador "Juntos desde" sobre la foto). Lo demás acompaña.
- Etiquetas de sección pequeñas en mayúsculas con espaciado ("PREGUNTA DEL DÍA"), contenido grande debajo.
- Lo que ya está resuelto se pliega a una línea ("Los dos respondieron · ver respuestas") para que lo pendiente suba.
- Las acciones destructivas no viven a la vista: van detrás (en el reverso de una tarjeta, en una confirmación).
- Nada de textos de instrucción ("Toca para…") salvo una pista discreta cuando el gesto no es obvio ("Desliza para recorrer su historia").

## 4. Vidrio en capas (glassmorphism)

Tres niveles, cada uno más opaco y con más desenfoque, para que se lea la profundidad:

| Capa | Para | Fondo | Desenfoque |
|---|---|---|---|
| 0 | tarjetas sobre el fondo | degradado blanco 12%→3.5% | 14px, saturate 160% |
| 1 | tarjeta elevada (héroe, "Hoy") | blanco ~8.5% | 16px |
| 2 | flotante (barra, avisos, héroe sobre foto) | oscuro ~62% | 24px, saturate 170% |

- Orilla de vidrio: borde 1px blanco 13%, más claro arriba e izquierda (26% / 20%), más `inset 0 1px 0` de brillo y una sombra suave abajo.
- El vidrio necesita algo detrás para lucir: luz ambiental (§5) o una foto (§6).
- Respaldo obligatorio: con `prefers-reduced-transparency: reduce` o sin `backdrop-filter`, fondo sólido.
- No pongas vidrio sobre cosas que representan papel (fotos colgadas, notas): ahí va color sólido y sombra.

## 5. Luz ambiental según la hora

Un script clásico **en el `<head>`** (no un módulo, no diferido) pone `data-luz` en `<html>` antes de pintar, así no hay parpadeo:

- `<5` madrugada · `<8` amanecer · `<17` día · `<20` atardecer · resto noche.
- Cada franja define `--amb-base` (fondo) y 3 manchas de color (`--amb-a/b/c`) más un acento (`--amb-acc`). Atardecer: naranjas y magentas. Noche: violeta y rosa.
- Actualiza `<meta name="theme-color">`, revisa cada 5 min y en `visibilitychange`.
- Es sutil a propósito. Si una foto tapa el fondo, el efecto casi no se ve; eso está bien. Ofrece reforzarlo, pero no lo impongas.

## 6. Portada a pantalla completa con profundidad

- Una foto de ellos arriba de Inicio, a todo lo ancho, con `mask-image` que la desvanece hacia abajo y un degradado encima (oscuro arriba para que se lean los nombres, el color del fondo abajo).
- El usuario elige la foto ("Usar de portada"). Si no elige, se usa la más reciente que **no sea privada**. Se guarda por pareja en localStorage.
- Si hay algo urgente (por ejemplo, la invitación para unir a la pareja), la portada no lo empuja fuera de la primera pantalla.
- **Parallax en capas**: la foto se mueve a media velocidad (`* .5`), una capa de brillo del color de la hora a otra (`* .22`, `mix-blend-mode: soft-light`) y el degradado va con la página. El contenido pasa por delante.
  - Usa la propiedad individual **`translate`** con una variable (`translate: 0 calc(var(--py) * .5px)`), no `transform`: así no choca con la animación de entrada que ya usa `transform` con una transición larga.
  - Actualiza `--py` con `requestAnimationFrame` y un tope (`min(scrollY, 900)`), con listener `passive`.
  - Sin movimiento con `prefers-reduced-motion`.

## 7. Neumorfismo sobre fondo oscuro

El relieve suave clásico (gris sobre gris) se ve lavado en modo oscuro y pierde contraste. Lo que funcionó:

- **Cara translúcida** que toma el color de lo que tiene detrás: `linear-gradient(145deg, rgba(255,255,255,.1), rgba(255,255,255,.02))`.
- **Dos sombras**: luz arriba a la izquierda (`-4px -4px 10px rgba(255,255,255,.07)`) y sombra abajo a la derecha (`5px 6px 14px rgba(0,0,0,.5)`), más un filo `inset 1px 1px 0` claro.
- **Al tocar se hunde** (`:active` con sombras `inset`). Sin transición en `box-shadow` (no es transform/opacity); el rebote de escala ya da la respuesta.
- Úsalo en botones secundarios, toques, flecha de regresar, botones de icono. En los **segmentos**, el riel va hundido y la opción elegida sobresale.
- **El botón principal conserva su color** (rosa o blanco), con el mismo tipo de sombra. Si todo es relieve gris, se pierde qué es lo importante.
- Con `prefers-contrast: more`, bordes más visibles.

## 8. Movimiento

Las reglas finas de curvas y duraciones están en la skill `animaciones-fluidas`; aquí va lo específico de una app así.

- Solo `transform` y `opacity`. Curva base `cubic-bezier(0.23,1,0.32,1)`; rebote pequeño `cubic-bezier(0.34,1.4,0.64,1)` solo en el movimiento, nunca en la opacidad.
- **Aparecer al bajar**: un `IntersectionObserver` marca tarjetas (`.rv` → `.rv-in`): suben 16px, escala .985→1, opacidad en ~260ms y movimiento con rebote en ~520ms. Escalona 50ms con un tope de 350ms; el lote se reinicia tras 120ms sin entradas.
- **Solo anima cuando el usuario llegó a la pantalla** (al abrir la app y durante ~900ms tras tocar una navegación o `popstate`). Lo que llega en vivo (realtime, actualizaciones) aparece sin animar; si no, la pantalla "baila" cada vez que la pareja hace algo.
- **Rebotito al tocar** (escala 1→.94→1.03→1, ~380ms) en botones y mosaicos. Para reiniciarlo, quita la clase, fuerza reflow y vuelve a ponerla. En la barra de pestañas salta el ícono, no el botón.
- **Un solo sistema de entrada.** Error real: el código viejo ponía `.rise` a las tarjetas de Inicio y el nuevo `.rv`; al terminar uno, el otro reiniciaba la animación y la tarjeta parpadeaba. Antes de añadir animaciones de entrada, busca las existentes (`animation:`, clases `enter/rise/fresh`) y quita o excluye las duplicadas.
- Respaldo `prefers-reduced-motion`: el script ni se activa y el CSS lo apaga todo.

## 9. Interacciones con carácter (ejemplo: el tendedero)

Cuando piden algo "único" e "interactivo", lo que funciona es una **metáfora física con una sola regla de interacción clara**:

- **Forma**: un lazo con pinzas que se recorre de lado a lado (`overflow-x: auto`, `scroll-snap-type: x proximity`). Con foto es una polaroid; sin foto, una nota amarilla. Cada año es un letrero colgado. Cada pieza tiene una inclinación propia (−3° a 3°).
- **Voltear al tocar**: el frente es un `<button aria-expanded>`; el reverso (nota, "37 días después de empezar", Ver foto, Borrar, Voltear) usa `inert` mientras no se ve. Mueve el foco al lado visible. Giro `rotateY(180deg)` con `backface-visibility: hidden` y curva con rebote.
- **Mecerse con física**: la velocidad del scroll empuja un resorte (rigidez ~120, amortiguación ~9, ángulo con tope de 10°) que escribe `--mece`; cada pieza lo multiplica por su propio factor `--k`, así no se mueven en bloque. Un pequeño vaivén al abrir invita a deslizar.
- **Accesible**: el contenedor es enfocable con `aria-label`, cada pieza tiene etiqueta (título y fecha), y nada se mece con movimiento reducido.

## 10. Medidas táctiles y casos límite

- Objetivos de toque de 44×44 como mínimo, también en el SE. Si una cuadrícula (por ejemplo, un calendario) no cabe, gana ancho con margen negativo en vez de achicar las celdas.
- Nombres largos (dos apodos con "&"): prevé que envuelvan a dos líneas sin romper el encabezado.
- `overflow-wrap: anywhere` en todo texto que escribe el usuario.
- Revisa que la página no tenga desplazamiento horizontal (`scrollWidth <= innerWidth`).
- Lo que aparece y desaparece conserva su espacio; los botones no cambian de lugar entre estados.

## 11. Privacidad en el diseño

- Lo marcado como privado nunca sale en portada, historia, notificaciones ni vistas previas.
- Las notificaciones son discretas: sin contenido íntimo en la pantalla bloqueada.
- Los textos que añade la app son generales; los nombres y detalles los pone el usuario.

## 12. Al terminar

Explica al usuario en su idioma, sin jerga, **qué va a ver** (no qué código cambiaste), cómo verlo (cerrar y abrir la app para que entre la nueva versión) y ofrece un solo ajuste concreto ("si el relieve se siente muy fuerte, dime y lo bajo").
