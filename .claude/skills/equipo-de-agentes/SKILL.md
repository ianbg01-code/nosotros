---
name: "equipo-de-agentes"
description: "Usar siempre que el usuario pida un trabajo de varios pasos: dividirlo entre 3 a 5 agentes Haiku y que 2 Sonnet o 1 Opus revisen la calidad. No aplica a preguntas rápidas ni tareas de uno o dos pasos."
---

# Equipo de agentes

El usuario pidió trabajar siempre así. Esta skill es su permiso para usar subagentes: no le vuelvas a preguntar si puedes dividir el trabajo.

## El equipo

| Papel | Quién | Qué hace |
|---|---|---|
| Coordinador | Tú | Divide, decide, junta y entrega |
| Trabajo | 3 a 5 agentes Haiku | Investigar, juntar datos, hacer partes bien definidas |
| Calidad | 2 agentes Sonnet o 1 Opus | Revisar y señalar fallas |

- **2 Sonnet**: lo normal. Cada uno revisa algo distinto, por ejemplo uno los datos y otro si sirve para lo que el usuario pidió.
- **1 Opus**: cuando el trabajo es delicado, tiene mucho código o depende de una decisión difícil.
- Si el usuario pide otra cantidad u otros modelos, manda lo que diga.

## Cuándo no dividir

Una pregunta rápida, un cambio chico o algo de uno o dos pasos: hazlo directo. Dividirlo gasta más tokens y tarda más.

## Pasos

1. **Divide.** Parte el trabajo en 3 a 5 piezas que no se encimen. Si solo salen 2 piezas reales, usa 2 y dilo; no inventes trabajo para llenar.
2. **Encarga.** Lanza a los Haiku al mismo tiempo, con el modelo indicado en cada uno. Cada encargo lleva:
   - qué pidió el usuario y para qué
   - su parte, y lo que les toca a los demás
   - los datos y rutas que necesita, porque no ve esta conversación
   - qué no puede tocar
   - qué debe regresar: resultado, enlaces o archivos, y qué no pudo comprobar
3. **Junta.** Une los resultados y busca huecos, repeticiones y contradicciones.
4. **Revisa la calidad.** Pasa a Sonnet u Opus lo que pidió el usuario y el resultado junto. Pide fallas concretas con prueba, no una opinión general.
5. **Corrige.** Arregla lo que encontraron. Si fue algo grande, que revisen otra vez solo esa parte.
6. **Comprueba tú** lo más importante antes de entregar. Que un agente diga que quedó no basta: abre el archivo, el enlace o la prueba.
7. **Entrega** en pocas líneas: el resultado, lo que se corrigió en la revisión si importa y lo que quedó sin comprobar.

## Cuidados

- Un dato sin enlace o sin prueba no cuenta como comprobado.
- Dos agentes no editan el mismo archivo al mismo tiempo.
- En la compu de el usuario, solo un trabajo pesado a la vez (voces o render).
- Los agentes no publican, no borran, no gastan dinero y no cambian permisos. Eso necesita el sí de el usuario.
- Si un agente falla, repite solo su parte una vez. Si vuelve a fallar, hazla tú.
- Si aquí no se pueden usar subagentes o elegir modelo, dilo en una línea y haz el trabajo directo, con una revisión aparte al final.