# Mejoras posibles (revisión por agentes, solo lectura)

Orden: dentro de cada área, de mayor a menor prioridad. Estado: [ ] pendiente, [x] hecho.
Esfuerzo S/M/L. "Confirmado" = verificado leyendo el código; "hipótesis" = sin ejecutar.

## A. Bugs y robustez
- [x] A1 (S, alto, confirmado) `sw.js:28`: el fetch handler está vacío, sin caché offline. Cachear el shell con **network-first** (para que tras publicar se vea la versión nueva) y sin cachear llamadas a supabase.co.
- [x] A2 (S, medio, hipótesis) `app.js` ~123 `subscribe()`: reintento realtime cada 3 s fijos con `loadAll`. Poner backoff exponencial y no reintentar si `navigator.onLine === false` (escuchar `online`).
- [x] A3 (S, medio, hipótesis) `app.js` `boot()`: error de red al abrir = pantalla de error sin reintento. Reintento automático corto y confirmar que el botón de `s-error` vuelve a llamar `boot()`.
- [x] A4 (M, medio, hipótesis) `refreshSoon()` llama `renderAll()` con hoja abierta y puede pisar lo que se escribe. Diferir el render si hay hoja abierta.
- [x] A5 (M, medio, confirmado en políticas) Storage permite que cualquiera de la pareja borre fotos/audios ajenos (`schema2.sql` fotos, `schema6.sql` voz) aunque las tablas solo dejan al dueño. Exigir que el objeto sea del propio usuario.
- [x] A6 (S, bajo-medio, hipótesis) `extras.js:90-101` `uploadPhoto`: si falla la miniatura solo hace `console.warn`; usar la foto grande como respaldo.
- [x] A7 (S, bajo, confirmado) `my_couple()` sin `revoke execute ... from public, anon` (`schema.sql:24`). Agregarlo en schema8 (las políticas corren como authenticated).
- [x] A8 (S, bajo, confirmado) `app.js` `loadAll()`: `rpc('streak')` sin revisar error; si falla se muestra 0. Conservar el valor anterior.

## B. Accesibilidad, estética y rendimiento PWA
Ya está bien (no repetir): safe-area, inputs de 16px, teclado con `interactive-widget`, aria en sheet/toast, Escape, movimiento reducido y hover con `(hover:hover)`.
- [x] B1 (resuelto en el service worker: revalida con `cache: no-cache`) (S, alto, hipótesis) Versión nueva tras publicar: `index.html` carga `styles.css`, `cuidado.css` y `app.js` sin `?v=`. Pages puede cachear ~10 min y la PWA en iPhone puede quedarse con la vieja. Agregar `?v=<versión>` a esos enlaces (los módulos importados se versionan desde `app.js`) o un `APP_VERSION`. Va junto con A1 (service worker network-first).
- [x] B2 (S, medio, confirmado) `.buy` mide 36px (`styles.css`): subir a 44px.
- [x] B3 (S, medio) Barra inferior 12px y 11px en ≤360px: subir a 12–13px.
- [x] B4 (S, medio) Iconos PNG pesados: `icon-512.png` ~180 KB, `icon-maskable-512.png` ~189 KB. Comprimir (no es código).
- [x] B5 (S, bajo) `index.html:339` visor de foto con `alt=""`: poner alt genérico actualizado por JS.
- [x] B6 (S, bajo) Revisar que `.beat` (`styles.css:17`) y `#s-loading` queden cubiertos por `prefers-reduced-motion`.
- [x] B7 (S, bajo, hipótesis) `aria-current` de la barra inferior quizá no se actualiza al cambiar de pestaña (`index.html:283`, `app.js`).

## C. Uso diario y notificaciones
- [x] C1 (S, alto) Invitación con un toque: con una sola persona, Inicio dice "Esperando a tu pareja" sin acción (`app.js:199`); el código solo está en Más → Ajustes (`index.html:485`, `app.js:273`). Tarjeta en Inicio con el código y botón "Compartir" (`navigator.share`, copiar como respaldo).
- [x] C2 (S, alto) Pedir permiso de notificaciones desde Inicio: hoy solo en Ajustes (`app.js:447-458`, `270-276`). Tarjeta descartable cuando hay pareja y este teléfono no tiene suscripción.
- [x] C3 (S, alto) Las tradiciones no mandan ningún aviso. Agregar a `due_reminders_base` (`schema2.sql:236-281`, patrón del evento `ev`) un union con la próxima fecha de `traditions` (month/day), clave `'trad'||id||año`, texto discreto "Mañana: <título> 🎉". Requiere schema8.
- [~] C4 (tabla y aviso listos en schema8, falta el interruptor en la app) (S, medio) Vales sin canjear: aviso semanal a quien los recibe, opcional (hipótesis: puede sentirse como presión). Requiere schema8.
- [x] C5 (M, medio) Recordatorio de rutina a las 9 am a quien tenga pasos sin marcar. Requiere schema8.
- [x] C6 (S, medio, criterio) `app.js:313`: el aviso de "Entre tú y yo" dice eso en la pantalla bloqueada, lo que revela que existe esa sección. Usar texto genérico. Además "Ahora: Molesto/Triste" muestra el ánimo en pantalla bloqueada (decisión del usuario pendiente).
- [ ] C7 (S, bajo) Nombres de fechas importantes en el cuerpo del aviso (`schema2.sql:245-278`): "cita médica" se vería en la pantalla bloqueada. Preguntar al usuario.
- [x] C8 (S, medio, hipótesis) Fila de accesos a un toque en Inicio (Lista, Cuentas, Vales), con el patrón `home()` de `cuidado2.js:40-46`.
- [x] C9 (S, bajo) `cuidado2.js:9` "Falta correr schema6.sql o schema7.sql" lo ve cualquiera; usar un aviso más neutro cuando ya estén corridos.

## D. Pulir funciones existentes
- [x] D1 (S, medio) "Nuestro año" rota solo 4 frases (`cuidado2.js` FRASES, `total % FRASES.length`): agregar 6–8.
- [x] D2 (S, medio-alto) "Esto o aquello" dice "Coincidencias: 0 de 0 contestadas por los dos". Con 0: "Contesten algunos pares para ver sus coincidencias"; si todas coinciden: "¡Coinciden en todo lo que han contestado! 💞".
- [x] D3 (S, alto) Reto semanal sin racha: con `S.plans` (kind 'reto', title = weekKey) calcular semanas seguidas y mostrar "Llevan 3 semanas seguidas". Confeti sutil solo con transform/opacity.
- [x] D4 (S, medio) Rutina: al llegar a 7 días completos mostrar "¡Una semana completa! 💞".
- [x] D5 (M, alto, hipótesis) Vales no aparecen en Inicio: línea "Tienes 2 vales por canjear" con el patrón `home()` de `cuidado2.js`.
- [x] D6 (M, medio-alto) Lugares por probar no alimentan la ruleta de citas (`datePool()` en `extras.js` solo usa planes 'cita'): sumar lugares pendientes o botón "Usar para la próxima vez".
- [x] D7 (S, bajo) Preguntas casi repetidas en `ideas.js` (líneas ~4 vs 63, ~9 vs 81); suavizar la ~53 ("cómo nos reconciliamos" presupone pelea).
- [x] D8 (hecho en DATE_IDEAS y RETOS; **QUESTIONS NO**: la pregunta del día se elige con `(día*37) % QUESTIONS.length` y las respuestas solo guardan la fecha, así que ampliar la lista cambiaría la pregunta mostrada en respuestas ya guardadas. Para ampliarla hay que fijar un tope por fecha o guardar el texto de la pregunta) Ampliar listas de `ideas.js`. Propuestas (español de México, tono de "ustedes"):
  - QUESTIONS: ¿Qué detalle mío te hace sentir en casa? / ¿Qué canción te pone de buen humor sin importar nada? / ¿Qué te gustaría que aprendiera a cocinar? / ¿Qué día normal de esta semana te gustaría repetir? / ¿Qué lugar de la ciudad te gustaría que descubriéramos juntos? / ¿Cuál es tu recuerdo más tierno de los dos? / ¿Qué hábito mío te gustaría que se te pegara? / ¿Qué parte de tu rutina te gustaría compartir más conmigo? / ¿Qué es lo que más te gusta que haga cuando llego? / ¿Qué te gustaría que supiéramos hacer juntos dentro de diez años?
  - DATE_IDEAS: Cenar en la azotea de un lugar con vista a la ciudad / Tour turístico por nuestra propia ciudad / Noche de tacos: cada quien elige un puesto nuevo / Ir a un tianguis o mercado de fin de semana / Clase de cerámica o de cocina por una tarde / Caminar a un mirador o cerro cercano al atardecer / Sesión de fotos instantáneas en un lugar bonito / Desayunar en un lugar que solo sirva un platillo / Cine de ciclo o de películas viejas / Menú de cinco tiempos en casa, uno cada quien
  - RETOS: Escríbanse un "buenos días" durante cinco días seguidos. / Lean 10 páginas del mismo libro esta semana y platiquen de lo que leyeron. / Cada quien prepara una bebida nueva para el otro. / Escojan tres lugares que quieran visitar este mes. / Un día entero, que el otro decida todo. / Graben juntos un audio de 30 segundos con algo bonito. / Caminen 30 minutos sin hablar de trabajo. / Cada quien escribe un recuerdo del mes y lo lee en voz alta. / Aprendan un juego nuevo y jueguen una partida cada noche. / Cada quien escoge un ingrediente sorpresa para la cena del otro.

## Orden sugerido para implementar
1) D3, D2, D8, D1, D4 (solo JS/datos, sin SQL). 2) A1+B1 (service worker + versión). 3) C1, C2 (tarjetas en Inicio). 4) B2, B3, B6 (CSS). 5) A2, A3. 6) schema8: A5, A7, C3, C4, C5. 7) D5, D6, C8.
