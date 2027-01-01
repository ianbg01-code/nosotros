---
name: "animaciones-web-fluidas"
description: "Usar al crear, corregir o pulir animaciones de una página web (entradas, scroll, hover, menús, modales, hero) para que se vean bien, fluidas y sin trabarse. Para video, usar animaciones-fluidas."
---

# Animaciones web fluidas

Meta: que la página se sienta rápida, clara y natural, también en un celular de gama media. Si una animación no orienta, no responde al usuario ni explica algo, quítala.

## 1. Primero revisa lo que ya existe

Casi siempre la página ya tiene animaciones. Antes de escribir código:

1. Mira qué usa el proyecto (CSS, Motion, GSAP, otra) y quédate con eso. No agregues una librería para algo que CSS resuelve.
2. Haz una lista de cada animación: elemento, qué la dispara, propiedades, duración y curva.
3. Marca cada una: conservar, corregir o quitar. Busca primero `transition: all`, `linear`, `ease`, duraciones de más de 500 ms y cambios de `width`, `height`, `top`, `left` o `margin`.
4. Corrige lo que está mal antes de agregar movimiento nuevo.
5. Conserva el diseño, los textos y los colores, salvo que pidan cambiarlos.

## 2. Un solo juego de valores

Define estos valores una vez y úsalos en toda la página. La consistencia hace que se sienta de una sola mano.

```css
:root {
  --dur-rapida: 140ms;   /* hover, presionar */
  --dur-media: 220ms;    /* menús, tooltips, pestañas */
  --dur-panel: 300ms;    /* modales, paneles */
  --dur-entrada: 600ms;  /* secciones y hero */

  --salida-suave: cubic-bezier(0.22, 1, 0.36, 1);  /* lo que aparece o responde */
  --ida-vuelta: cubic-bezier(0.65, 0, 0.35, 1);    /* lo que cambia de lugar */
}
```

- Lo que aparece arranca rápido y frena suave. No uses `ease-in` para entradas: se siente tardado.
- `linear` solo para giros continuos, barras de progreso y movimiento atado al scroll.
- Cerrar dura entre 20 y 30 % menos que abrir.
- Si algo se siente lento, baja la duración antes de cambiar la curva.
- Lo que se usa muchas veces al día se anima muy poco o nada.
- Rebote solo en detalles pequeños. Nunca en texto largo ni en paneles serios.

## 3. Que no se trabe

- Anima `transform` y `opacity`. Son lo más barato para el navegador.
- Cambia lo caro por lo barato:

| En vez de animar | Usa |
|---|---|
| `top`, `left`, `margin` | `translate` |
| `width`, `height` | `scale`, si no deforma el contenido |
| `box-shadow` | la opacidad de un `::after` que ya trae la sombra |
| altura de un acordeón | `grid-template-rows` de `0fr` a `1fr` (recalcula el diseño: solo en bloques chicos) |

- Escribe las propiedades exactas. Nunca `transition: all`.
- Desenfoques animados: pocos y pequeños. En Safari pesan mucho.
- `will-change` solo si ya viste un problema, en el elemento que se mueve, y quítalo si no ayuda.
- No escuches `scroll` para cambiar estilos a mano. Usa `IntersectionObserver` o animaciones de scroll de CSS.
- En React no cambies estado en cada cuadro. Escribe en `ref.current.style` o usa los valores de movimiento de la librería.
- Si se traba mientras la página carga o navega, pasa esa animación a CSS o a `element.animate()`.
- Pausa lo que se repite sin fin cuando no está en pantalla.

## 4. Recetas

### Botones y tarjetas

```css
.boton { transition: transform var(--dur-rapida) var(--salida-suave); }
.boton:active { transform: scale(0.97); }

@media (hover: hover) and (pointer: fine) {
  .tarjeta { transition: transform var(--dur-media) var(--salida-suave); }
  .tarjeta:hover { transform: translateY(-4px); }
}
```

El `@media` evita que el hover se quede pegado en celulares. Si la tarjeta tiembla al pasar el mouse por el borde, pon el hover en un contenedor fijo y mueve al hijo.

### Secciones que aparecen al bajar

El contenido solo se esconde si JavaScript está funcionando. Así nunca queda una página en blanco.

```css
.js .aparece { opacity: 0; transform: translateY(20px); }
.js .aparece.visible {
  opacity: 1;
  transform: none;
  transition:
    opacity var(--dur-entrada) var(--salida-suave),
    transform var(--dur-entrada) var(--salida-suave);
  transition-delay: calc(var(--i, 0) * 60ms);
}
```

```html
<!-- en el <head>, para que no parpadee -->
<script>
  if ('IntersectionObserver' in window) document.documentElement.classList.add('js');
</script>
```

```js
if ('IntersectionObserver' in window) {
  const obs = new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('visible');
      obs.unobserve(e.target); // una sola vez
    }
  }, { threshold: 0.15 });
  document.querySelectorAll('.aparece').forEach((el) => obs.observe(el));
}
```

- En un grupo, pon `style="--i:0"`, `--i:1`, etc. Que el retraso total no pase de unos 400 ms.
- No pongas `.aparece` en todo. Úsalo en lo que de verdad presenta una sección.
- Lo más importante de la primera pantalla se ve de inmediato. No escondas el título ni la imagen principal esperando a JavaScript.
- Un bloque más alto que la pantalla quizá nunca llegue al 15 % visible: usa `threshold: 0` o anima sus partes.
- Si la tarjeta también tiene hover, pon `.aparece` en un contenedor para que los dos `transform` no choquen.

### Menús y modales

- El menú crece desde el botón que lo abrió (`transform-origin`).
- El modal entra de `scale(0.96)` a `1` con opacidad. Nunca desde `scale(0)`.
- Usa transiciones, no keyframes, en lo que se abre y se cierra: si el usuario se arrepiente a la mitad, sigue desde donde iba.
- Al cerrar, quita el elemento cuando termine, pero no bloquees los clics mientras tanto. Ten un respaldo por si `transitionend` no llega.

### Hero y fondos

- Un protagonista. Lo demás acompaña con movimientos más chicos.
- Orden: título, texto, botón. Empieza cada uno antes de que termine el anterior.
- Parallax ligero y nunca en el texto que se está leyendo.
- Movimiento constante del fondo: lento y casi imperceptible.

### Movimiento atado al scroll

```css
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: view()) {
    .imagen {
      animation: acercar linear both;
      animation-timeline: view();
      animation-range: entry 0% cover 50%;
    }
  }
}
@keyframes acercar { from { transform: scale(0.94); } to { transform: scale(1); } }
```

Donde no haya soporte, la imagen simplemente se ve normal. No secuestres el scroll ni cambies su velocidad.

## 5. Accesibilidad

Algunas personas se marean con el movimiento. Respeta su ajuste: quita desplazamientos, parallax y repeticiones, y deja como mucho un cambio corto de opacidad.

```css
@media (prefers-reduced-motion: reduce) {
  .js .aparece, .js .aparece.visible { transform: none; transition: opacity 150ms linear; transition-delay: 0ms; }
  .tarjeta:hover, .boton:active { transform: none; }
}
```

Revisa también lo que se mueve con JavaScript (`matchMedia('(prefers-reduced-motion: reduce)')`). Nada debe parpadear más de tres veces por segundo. Lo que se mueve solo por más de 5 segundos necesita forma de pausarse.

## 6. Síntoma y arreglo

| Se ve así | Revisa |
|---|---|
| Robótico | `linear` o `ease`: usa `--salida-suave` |
| Pesado o lento | Duración: bájala |
| A tirones | Propiedades caras, desenfoques o página ocupada |
| Todo aparece de golpe | Escalona de 40 a 80 ms |
| Parpadea al cargar | El estado inicial se pone demasiado tarde |
| Brinca al final | El último cuadro no coincide con el estado real |
| Salta si haces clic rápido | Keyframes donde debía haber transición |
| Empuja el contenido | Se anima el tamaño o falta reservar el espacio |
| Cansa | Hay demasiadas: quita la mitad |

## 7. Antes de entregar

1. Ábrela en tamaño de celular y de escritorio, y mira las animaciones, no solo el código.
2. Haz clic rápido varias veces en menús y modales.
3. Baja rápido hasta el final: ninguna sección debe quedar vacía.
4. Prueba con movimiento reducido y con teclado.
5. Si puedes, graba en el panel Performance y busca cuadros perdidos. En una compu rápida casi todo se ve bien, así que pide probarla en un celular real si tú no puedes.
6. Di qué cambiaste, qué quitaste y qué no pudiste probar.