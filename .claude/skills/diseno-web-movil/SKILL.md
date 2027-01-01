---
name: diseno-web-movil
description: Guía para diseñar o mejorar páginas y aplicaciones que se vean y se usen bien en teléfono y computadora. Úsala siempre que se cree, rediseñe o revise una interfaz web o móvil (pantallas, formularios, tableros, landing pages, menús, listas), o cuando alguien diga que algo se ve confuso, amontonado, plano, cansado de usar o "mejora el diseño", aunque no mencione la palabra diseño.
---

# Diseño para teléfono y computadora

Diseña primero para el teléfono: obliga a decidir qué importa. La computadora agrega espacio, no relleno.

## 1. Antes de dibujar
- ¿Qué viene a hacer la persona en esta pantalla? Una frase. Eso va arriba y es la acción principal.
- ¿Qué usa a diario y qué de vez en cuando? Lo diario a un toque; lo demás en otra pestaña o desplegable.
- Si ya hay un sistema (colores, componentes, tipografía), úsalo. No inventes un segundo estilo.

## 2. Jerarquía y orden
- Un solo protagonista por pantalla y un solo botón primario; los demás son secundarios o enlaces.
- Agrupa con espacio antes que con líneas o cajas. Evita cajas dentro de cajas.
- Si hay que bajar mucho para algo frecuente, divide: 2 a 5 pestañas, atajos en la tarjeta principal.
- Cada dato se dice una vez.

## 3. Medidas
- Espaciado en múltiplos de 8 (4 para detalles): 4, 8, 16, 24, 32, 48.
- Máximo 4 o 5 tamaños de letra. Cuerpo 15–17 px; nada menor de 13 px; campos de 16 px (evita el zoom en iPhone).
- Línea de texto de 45 a 75 caracteres; interlineado ~1.5.
- Objetivos táctiles de 44 × 44 px como mínimo, separados.
- Radios y sombras de una sola familia.

## 4. Teléfono
- Navegación principal abajo (3 a 5 destinos con icono y texto).
- Acciones importantes al alcance del pulgar.
- Respeta `env(safe-area-inset-*)`; que nada fijo tape contenido (`scroll-margin`, padding inferior).
- Una columna, sin desborde horizontal. Prueba a 360 px y con letra grande.
- Formularios cortos en hoja inferior; largos a pantalla completa con regresar.
- El botón Atrás debe cerrar lo último que se abrió.

## 5. Computadora
- No estires la columna del teléfono: ancho máximo de contenido (~1100 px; texto ~700 px).
- De ~900 px en adelante: navegación lateral o superior, 2 o 3 columnas, lista y detalle lado a lado.
- Ratón y teclado: estados hover (solo con `(hover:hover) and (pointer:fine)`), foco visible, Esc cierra, Enter envía.
- Modales centrados en lugar de hojas inferiores.

```css
.layout { display: grid; gap: 24px; padding: 16px; max-width: 1100px; margin-inline: auto; }
@media (min-width: 900px) { .layout { grid-template-columns: 240px 1fr; padding: 32px; } }
```

## 6. Color y profundidad
- Un fondo, superficies en 2 o 3 niveles y un color de acento reservado para lo accionable.
- Contraste: texto 4.5:1; texto grande e iconos 3:1.
- El estado nunca depende solo del color: agrega texto o icono.
- Vidrio, sombras suaves o degradados: con medida y siempre legibles.

## 7. Listas, datos y detalles
- Listas de opciones: desplegables con nombre visible y detalle al abrir.
- Cifras clave grandes en tarjetas, con etiqueta corta.
- Diseña los estados: vacío (qué hacer), cargando, error (cómo seguir) y sin conexión.
- Textos cortos, con palabras de la persona; botones con verbo ("Guardar método").
- Acciones destructivas: separadas, con confirmación que diga qué se borra.

## 8. Movimiento
- Solo si orienta o responde a un toque.
- 100–150 ms al tocar, 200–300 ms en paneles; salidas más cortas.
- Entrada con `cubic-bezier(0.23,1,0.32,1)`; anima solo `transform` y `opacity`.
- Varios elementos: escalonados 30–60 ms.
- Respeta `prefers-reduced-motion`. Lo que se repite todo el día casi no se anima.

## 9. Accesibilidad
- HTML semántico (`button`, `details`, `label`); ARIA solo si no hay elemento nativo.
- Todo funciona con teclado y lector de pantalla; el foco no se pierde al redibujar.

## 10. Antes de entregar
Toma capturas en teléfono (360–412 px) y computadora (1280 px) y **míralas**.
- [ ] La acción principal se entiende en 2 segundos.
- [ ] Sin desborde, texto cortado ni cosas tapadas.
- [ ] Objetivos ≥ 44 px y contraste suficiente.
- [ ] Estados vacío y error resueltos.
- [ ] Probado con datos largos, sin datos y con movimiento reducido.
- [ ] Sin errores en consola.
