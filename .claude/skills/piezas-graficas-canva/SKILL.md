---
name: "piezas-graficas-canva"
description: "Usar para crear o corregir piezas gráficas (identidad, carteles, presentaciones, mockups) en Canva o con pasos para Photoshop, revisando textos, paleta y requisitos del proyecto."
---

# Piezas gráficas en Canva y Photoshop

## Cuándo usar
Cuando el usuario pida una identidad de marca, un cartel, una presentación de marca, un moodboard, mockups o piezas de anuncio para un proyecto de diseño.

## Antes de empezar
1. Define qué se entrega: archivo editable en Canva, imagen final (JPG o PNG), o pasos para que el usuario lo haga en Photoshop. Si el usuario pidió solo ideas y pasos, no produzcas las piezas.
2. Usa la paleta y las tipografías del proyecto tal cual. Ejemplo del proyecto TATEMA: Carbón #1E1E1E, Brasa #E2572B, Ámbar #F2A541, Acero #8A8F94, Humo #EDE8E1; Archivo Black para títulos e Inter para texto.
3. Si el contenido sale de una fuente (un cartel académico, un PDF), usa solo esa fuente, la captura que dio el usuario y las figuras de su carpeta. No inventes datos, nombres ni secciones como "Uso de IA".
4. Si el proyecto tiene requisitos del profesor, cópialos en una lista antes de diseñar.

## Flujo en Canva
1. Si create-design falla por falta de créditos de IA, dilo y construye la pieza como presentación o página con elementos editables, no como imagen plana.
2. Para editar: read-design abre la transacción, edit-design-v2 aplica los cambios y luego se confirma (commit) para que se guarden.
3. Si el entorno no puede descargar imágenes (por ejemplo, Unsplash está bloqueado), pide al usuario que las descargue y las suba.
4. Para gráficas, regénéralas con matplotlib y usa las figuras de la carpeta del proyecto cuando existan.
5. Revisa cada página: texto encimado, texto cortado, fuentes ilegibles.

## Flujo en Photoshop (cuando lo hace el usuario)
- Da pasos numerados con el nombre exacto de la herramienta y del menú. El usuario trabaja en Mac con la interfaz en inglés, así que pon el nombre en inglés entre paréntesis.
- Pide captura después de cada paso importante y corrige según lo que se ve.
- Revisa los textos del logo letra por letra. Hubo un error de "CAVE" en vez de "CABE" que quedó pendiente. Lo mismo aplica a cualquier slogan o nombre.

## Revisión final
- Ortografía de títulos, slogan y datos.
- Consistencia con la paleta y la tipografía.
- Cumplimiento: marca cada requisito de la lista del profesor y di cuál no cubre la pieza.
- Si la rúbrica solo da puntos, estima la cobertura y señala el criterio más débil.
- Los textos de la pieza también pasan por la skill humanizar-texto.

## Correcciones ya acordadas (no repetir)
- Usar el estilo de la primera presentación de marca, no el segundo estilo de Canva.
- No empezar por un PDF cuando el usuario pidió piezas editables.
- En un cartel que se ve vacío, rellenar con contenido del original, no con texto inventado.
- Si el usuario pide texto justificado o fuentes más grandes, hazlo tal cual lo pidió.
- No rehacer todo cuando solo pidió un cambio puntual.

## No hacer
- No inventes cifras, nombres de personas ni logos de terceros.
- No entregues sin revisar el texto final letra por letra.