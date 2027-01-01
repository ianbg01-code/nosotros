# Nosotros: contexto para Claude Code

PWA privada para una pareja de la misma ciudad (no es a distancia; se ven seguido, pero todavía no viven juntos) (él usa Android y ella iPhone; ella no usa Claude). Todo está pensado para el teléfono. La app y el usuario hablan en **español de México**.
En vivo en https://ianbg01-code.github.io/nosotros/. GitHub Pages publica la rama `main`, así que hacer push a main es publicar.

## Stack
- HTML, CSS y JS vanilla con módulos ES, sin build. `vendor/supabase.js` es la build UMD 2.x.
- Supabase (plan gratis): auth, Postgres con RLS en todo vía `public.my_couple()`, realtime (publicación `supabase_realtime`) y storage privado.
  - Bucket `fotos`: solo JPEG, 4 MB, una carpeta `<couple_id>/` por pareja.
  - Bucket `voz`: audio de hasta 1 MB.
- La URL y la llave publicable están en `config.js`. La llave publicable es pública por diseño.
- Edge Function `supabase/functions/notify` (web push):
  - GET devuelve la llave pública VAPID.
  - POST con el JWT del usuario manda un push a su pareja.
  - POST con el header `x-cron-secret` corre `due_reminders()`.
- pg_cron `nosotros-recordatorios` a las 15:00 UTC (9 am en Monterrey). Su SQL se genera en `llaves.html`. Activo (confirmado por el usuario); se revisa con `select jobname, schedule, active from cron.job;`.
- La CSP (meta en `index.html`) solo permite `'self'` y el origen de Supabase. Prohíbe scripts inline y APIs externas.

## Archivos
- `app.js`: núcleo. Incluye boot, `loadAll`, realtime, `renderAll`, hojas (`openSheet`/`closeSheet`, `TITLES`) y el objeto `CTX` que se pasa a los módulos.
- Cada módulo exporta `TABLES`, `setup(CTX)`, `load()` y `render()`:
  - `extras.js`: Recuerdos, Privado con PIN, cartas, pregunta del día, planes, deseos, me gusta y calendario.
  - `tools.js`: "nos vemos en", la lista de compras, cuentas y respaldo.
  - `girasol.js`: de día, al abrir la app, un girasol se levanta junto a un bolillo calentito y se difuminan (prueba `node pruebas/girasol-ui.js`). De noche sale una escena de ellos dos (`pelis.js`/`pelis.css`, propias: no recrean personajes ni escenas de películas), y de día se turnan con la de la hora.
  - `luciernagas.js`: de noche, dos luciérnagas en Inicio que forman un corazón al juntarse (solo transform/opacity; no corre fuera de Inicio ni con reducir movimiento). Prueba `node pruebas/luciernagas-ui.js`.
  - `cycle.js`: calendario del ciclo (pestaña principal `v-cycle`, visible si hay ciclo propio o compartido). Arriba, selector fijo de 3 partes (`cy-tabs.js`, `irA(tab)`, recuerda `nos.cyTab`; la tarjeta de Inicio y el aviso del ciclo abren siempre la parte Ciclo): **Ciclo** (tarjeta de hoy con botones rápidos "Relación hoy"/"Pastilla" + calendario, `#cycleBody`) · **Intimidad** (`#intimBody` y `#metodoBody`) · **Más** (consejos, historial, médica, importar, ajustes; `#cycleMore`). Prueba `node pruebas/cy-tabs-ui.js`. Cálculo en `cycle-calc.js` (mediana + rango calibrado, lútea 13 o personal, modo preciso temperatura/LH/moco), textos en `cycle-content.js`, importación en `cycle-import.js` (se carga con `import()`). La pareja nunca ve temperatura/LH/moco; lee lo compartido por `partner_cycle_today()`.
  - `cuidado.js`: manual de uso y check-in semanal.
  - `cuidado2.js`: registro `FEATURES` con vales, paseos, consuelo, recetas, canción de la semana, lugares por probar, rutina, tradiciones, "Nuestro año", gratitud, energía, relojes, vibración, visitas, reto, cápsula, "esto o aquello", quiz, meta de ahorro y voz. Cada feature crea su hoja y su fila en Más, en el grupo que indica `LUGAR`.
- `data.js`: ánimos y toques (`PINGS`). `ideas.js`: preguntas, citas, retos y pares.
- `styles.css`: estilos generales, estilo "glass" oscuro. `cuidado.css`: estilos de las funciones nuevas.
- `supabase/schema.sql` → `schema16.sql`: se corren en orden en el SQL Editor y son idempotentes.
  - El usuario confirmó (28 dic 2026 y 1 ene 2027) que corrió todo hasta **schema15** en orden, que la función `notify` del repo está publicada con sus tres secretos, que el recordatorio de pg_cron está activo y que las URLs de Auth están bien. Si se cambia un schema, hay que volver a correrlo. Mientras falte una tabla, la app muestra "Esta parte aún se está preparando".
  - `supabase/schema6y7.sql` es schema6 + schema7 juntos (se regenera con `cat` si cambian) para pegarlo una sola vez.
  - **schema8.sql** (permisos de Storage solo del dueño, `my_couple()` cerrada a anónimos, avisos de tradiciones, vales y rutina, tabla `reminder_prefs`) va después de schema7. `supabase/schema6a8.sql` junta 6+7+8.
  - **schema7.sql** (Vales, paseos, Caja de consuelo, recetas, canción, lugares, rutina y tradiciones) va después de schema6.
  - **schema11.sql** (avisos y seguridad del servidor: `notify_due()`, reintentos, límite de envíos `notify_allow()`, `push_subs` válidos y con tope, máximo dos por pareja, funciones con permisos elevados cerradas a anónimos) va AL FINAL; si se repite cualquier schema anterior, se vuelve a correr. La función `notify` se publica con "Verify JWT" apagado (ella misma revisa sesión y secreto). Pruebas: `node pruebas/m4-sql.mjs`, `m4-notify.mjs`, `m4-llaves.mjs`.
  - **schema12.sql** (seguridad extra: cada quien borra solo sus teléfonos, topes de filas faltantes) va después de schema11; si se repite un schema anterior, se vuelven a correr 11 y 12. Prueba: `node pruebas/sqltest12.mjs`.
  - **schema13.sql** (arreglos de la auditoría de dic 2026: fechas en rango, horas puestas por el servidor, fotos solo las borra quien las subió, la pareja ve cuántos pasos de rutina llevas y no cuáles (`routine_partner()`), `cycle_logs`/`cycle_predictions`/`wish_bought` fuera del "en vivo", código de pareja de 10 caracteres que cambia al completarse, avisos de fechas y tradiciones sin el nombre) va después de schema12; si se repite un schema anterior, se vuelven a correr 11, 12 y 13. Prueba: `node pruebas/sqltest13.mjs`.
  - **schema14.sql** (Intimidad: `intimacy` = días con relaciones, en vivo y visible para los dos; `ec_doses` = pastilla del día siguiente, la ve quien la tomó o la anotó, y la pareja solo si ella comparte su ciclo; fuera del "en vivo"; nada en avisos ni respaldo) va después de schema13; si se repite un schema anterior, se vuelven a correr 11, 12, 13 y 14. Pruebas: `node pruebas/sqltest14.mjs`, `node pruebas/intimidad-content.mjs`, `node pruebas/intimidad-ui.js`. UI en `intimidad.js` + `intimidad-content.js` + `d-intimidad.css`, en la parte Intimidad de Ciclo (`#intimBody`).
  - **schema15.sql** (`contraception` = método anticonceptivo activo: cada quien el suyo; la pareja anota el de ella solo con su permiso `partner_log`; `visible` lo decide la dueña del método) va después de schema14; si se repite un schema anterior, se vuelven a correr 11 a 15. Prueba: `node pruebas/sqltest15.mjs`, `node pruebas/metodo-content.mjs`. UI en `metodo.js` + `metodo-content.js` + `d-metodo.css` (`#metodoBody`, debajo de Intimidad). Cifras solo del documento de referencia.
  - **schema16.sql** (revisión de enero 2027: `routine_checks` fuera del "en vivo", porque al desmarcar revelaba qué paso era; si ella pone fin a un método que anotó la pareja, la anotación pasa a ser suya y deja de verse sin `visible`) va después de schema15; si se repite un schema anterior, se vuelven a correr 11 a 16. Prueba: `node pruebas/sqltest16.mjs`. **Falta que el usuario lo corra.**
  - `supabase/schema9y10.sql` junta 9+10 (regenerar con `cat` si cambian).
  - **schema10.sql** (la pareja anota inicio/fin con permiso de ella) va después de schema9. Prueba: `node pruebas/sqltest10.mjs` y `node pruebas/anota-ui.js` (mock `pl=1|0`).
  - **schema9.sql** (ciclo: registro diario `cycle_logs`, `cycle_predictions`, modo, compartir selectivo, `partner_cycle_today()`) va después de schema8. Re-correr schema5 restaura los avisos viejos del ciclo: volver a correr schema9.

## Navegación (rediseño)
- Barra de 5: Ciclo · Recuerdos · Inicio (en medio) · Planes · Más. Recuerdos (segmentos Cartas · Álbum · Historia · Privado; álbum en mosaico por mes) · Ciclo (siempre visible; sin datos muestra calendario vacío e invitación) · Planes · Más.
- Más = 5 tarjetas (`data-hub`: cuidar, juntos, fechas, juegos, casa) que abren su pantalla `#hub-<k>` con regresar; abajo "Ajustes y respaldo" (el respaldo es un grupo dentro de Ajustes). `LUGAR` en `cuidado2.js` dice en qué hub va cada fila.
- `openSheet`: los nombres en `SHEET_ONLY` (formularios cortos) suben desde abajo; todo lo demás es pantalla completa (`.sheet.full`) con flecha de regresar. Atrás de Android cierra la hoja y luego el hub (`history.pushState`/`popstate` en `app.js`).
- Toques y accesos de Inicio aprenden de lo que usa cada quien (`nos-uso` en localStorage, solo en el teléfono; cuenta cada `openSheet` de pantalla completa, `data-plan`/`data-go` y segmentos de Planes; prueba `node pruebas/aprende-ui.js`; reciente y misma franja del día pesan más; el orden se fija al abrir y no cambia justo tras tocar).
- Inicio arranca con el contador "Juntos desde". Corazón arriba a la derecha (`hoy.js`, hoja `hoy`): lo que hizo la pareja en las últimas 24 h, armado con lo ya cargado (ánimo, toques, pregunta, cartas, fotos, frasco y demás FEATURES); punto rosa si hay algo sin ver (`nos-hoy-visto-<id>` en localStorage). Prueba: `node pruebas/hoy-ui.js`.
- Inicio: ánimos, 3 toques + "Todos" (hoja `pings`), pregunta del día (se pliega a una línea cuando los dos respondieron), tarjeta "Hoy" (nos vemos, ciclo, vales), accesos, contador. La energía está en la hoja del ánimo.
- "Próxima vez que nos vemos" vive arriba de la hoja `events` ("Nuestras fechas"); `openSheet('meet')` abre esa hoja en la sección `#evMeet`.
- Planes: segmentos Juntos (con "Ruleta e ideas" plegada) · Fechas (próxima vez + calendario) · Lista · Deseos. `data-plan="<pane>"` abre Planes en ese segmento. "Lo que nos gusta" es la hoja `likes` en Más › Cuidarnos.
- Esto o aquello cambia cada lunes: 4 pares de la semana (`semanaPares` en `ideas.js`; no reordenar `PARES`, se guarda por índice), uno a la vez. Quiz: pregunta sugerida (`QUIZ`) arriba con "Otra", el formulario propio plegado; Manual y Quiz ponen lo de la pareja primero.

## Contenido nuevo en cada revisión (pedido del usuario)
En cada revisión de seguridad o auditoría, renueva el contenido de juegos y frases:
- **Esto o aquello** (`PARES` en `ideas.js`): mira en qué semana va `semanaPares(hoy)`. Si quedan menos de 8 semanas antes de que el ciclo vuelva a empezar, agrega pares nuevos y distintos AL FINAL. Nunca borres ni reordenes, porque las respuestas se guardan por índice. Lo viejo se retira sacándolo de la rotación (lista de índices retirados), no borrándolo, para que el historial siga leyéndose.
- **Quiz** (`QUIZ`), **reto** (`RETOS`), **pregunta del día**, y mensajes y planes de pareja en `cycle-content.js`: agrega unos 20 nuevos que no repitan los existentes y retira los más gastados de la rotación. Las preguntas que la pareja ya respondió se quedan con su respuesta.
- No se puede ver qué respondió la pareja (no hay acceso a sus datos): "terminado" se decide por las semanas de la rotación.
- Textos cálidos, sin nada explícito ni que culpe al ciclo. Corre `pruebas/juegos-ui.js` y `pruebas/mejoras1.js`.

## Reglas (no romper)
- **Llaves y contraseñas:** nunca pedir ni manejar la llave `service_role`/secret, la contraseña de la base de datos, la llave privada VAPID ni el CRON_SECRET. El usuario las pone en Supabase Secrets.
- **Datos personales:** no mandar datos del usuario a servicios externos.
- **Notificaciones:** siempre discretas; no muestran contenido privado en la pantalla bloqueada. Las del ciclo nunca dicen "periodo".
- **Ciclo (dato de salud):**
  - Solo la dueña escribe. Excepción (schema10.sql): si ella activa Compartir y "Permitir que <pareja> anote" (`partner_log`), la pareja puede agregar inicios, marcar el fin y borrar solo lo que él anotó; nunca síntomas, notas, temperatura ni ajustes. `cycle_days.added_by` guarda quién anotó y a ella le llega un aviso discreto.
  - La pareja solo lo ve si ella activa "Compartir".
  - Ella puede borrar todo.
  - La app dice que los cálculos son estimados y que no sirven como método anticonceptivo.
- **SQL:** toda tabla nueva lleva RLS por pareja, tope `row_cap`, idempotencia y realtime. Las funciones que solo debe correr el servidor se otorgan únicamente a `service_role`.
- **Si falta una tabla:** si falta una tabla o columna nueva, la app debe seguir funcionando; `load()` tolera el error.
- **Animación:** solo `transform` y `opacity`, con la curva `cubic-bezier(0.23,1,0.32,1)`, respaldo para `prefers-reduced-motion`, y hover solo con `(hover:hover) and (pointer:fine)`. Excepción pedida por el usuario: los rebotes pequeños de `movimiento.css` (`--e-back`). `movimiento.js` hace aparecer tarjetas al bajar o al cambiar de pantalla (no en actualizaciones en vivo) y da un rebotito a lo que se toca.
- **Git:**
  - Mensajes de commit en español que terminen con las líneas de atribución que indique la sesión.
  - No crear PRs si no los piden.
  - Probar antes de hacer push a main.

## Pruebas (`pruebas/`)
- **UI con Supabase simulado:**
  1. Sirve el repo con `python3 -m http.server 8766`.
  2. Corre `node pruebas/shots6.js`. Usa Playwright en iPhone 13, iPhone SE y Pixel 7, guarda capturas en `pruebas/shots6/` e imprime los errores de consola por teléfono; debe salir `[]`.
  3. Corre `node pruebas/writes6.js` para probar escrituras.
  - `mock6.js` reemplaza `vendor/supabase.js` y acepta estos parámetros de URL: `m=home|empty|nota|answered`, `cy=me|her` y `d=<día del ciclo>`, `k=1` para datos de las funciones nuevas, y `e=1` para simular tablas faltantes.
- **SQL con RLS en pglite:** `cd pruebas && npm i && node sqltest6.mjs` y `node sqltest7.mjs` (vales y paseos). Hojas (servidor en :8766; `pruebas/sw.js` prueba el modo sin señal y `pruebas/mejoras1.js` los textos de reto y Esto o aquello): `node pruebas/vales.js`, `paseos.js`, `consuelo.js`, `sinfecha.js` y `<función>-ui.js` (ano, recetas, cancion, lugares, rutina, tradiciones). Los `ERROR` que salen son los rechazos esperados.
- **Montos:** `node pruebas/money6.mjs`.
- **Verificación por área:** `node pruebas/v-hoy.js` (recuperar contraseña con mock `out=1` y `rec=1`, pregunta plegada, Próxima vez dentro de Fechas, Respaldo en Ajustes), `node pruebas/v-v1.js` (Inicio, Hoy, Ciclo), `v-v2.js` (Recuerdos, Privado, Planes), `v-v3.js` (Más, Ajustes); también `atras-ui.js`, `m1-ciclo-ui.js`, `m2-recuerdos-ui.js`, `m3-funciones-ui.js`, `m5-acceso.js`.
- **Ciclo:** referencia clínica = el PDF "Ciclo Menstrual, Anticoncepción y Predicción" que dio el usuario (FIGO 2018: ciclo 24–38, sangrado ≤8 días, media 4–6; nunca un 28 fijo; los ciclos con pastilla de emergencia no entran al cálculo; rangos, no fechas seguras; sin cycle-blaming). El calendario rellena la semana con días del mes anterior/siguiente y marca "Podría terminar". `node pruebas/ciclo-asserts.mjs` (casos del cálculo), `node pruebas/shots-ciclo.js` (vista en 3 teléfonos; mock acepta `p=1` modo preciso), `node pruebas/sqltest9.mjs` (RLS de schema9).
- **Contra Supabase real (Node):** usa `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt` y solo lecturas anónimas. No crear cuentas.

## Tareas programadas existentes
- **Revisión de seguridad semanal:** domingos a la 1:23 pm, hora de Monterrey. Actualiza `vendor/supabase.js` dentro de 2.x, hace chequeos anónimos de solo lectura y hace commit a main.
- **"Widget: Tiempo juntos":** cada hora.

## Ideas aprobadas por el usuario (orden sugerido)
- Hecho: Vales, Bitácora de paseos, Caja de consuelo, Recetas juntos, Canción de la semana, Lugares por probar, Rutina compartida, Tradiciones anuales y Nuestro año (todo en schema7.sql salvo Nuestro año, que no usa tabla nueva; paseos y recetas sin foto por ahora). Descartadas por ya existir: Una línea al día (≈ Frasco de gratitud) y Ruleta de cariño (≈ frase del día).
- La lista de ideas aprobadas está completa. Para nuevas funciones se usó un flujo de fragmentos (código, SQL, mock, pruebas) que se integra y revisa antes del commit.
- Descartada por el usuario: zonas horarias. Aplazadas hasta que vivan juntos: Reparto del hogar, Mantenimiento de la casa, Nuestros acuerdos de convivencia.

## Pendiente / sin comprobar
- Orden de los schemas: schema.sql → schema2…schema10 → schema11 → schema12 → schema13 → schema14 → schema15 → schema16 (idempotentes; si se repite uno anterior, se vuelven a correr 11 a 16). El usuario confirmó (1 ene 2027) que corrió 13, 14 y 15; falta el 16. El correo integrado de Supabase (recuperar contraseña) tiene un límite bajo por hora.
- Faltan pruebas en teléfonos reales:
  - Grabar y escuchar voz en el iPhone (audio/mp4).
  - Vibración en Android.
  - Push de voz y push del ciclo.
- `push_read` deja ver los teléfonos de la pareja porque `notify` los lee con la sesión del usuario; cerrarlo exige cambiar `notify` a la llave del servidor y volver a publicarla (sin la llave privada VAPID esos datos no sirven para mandar avisos).

- Las luciérnagas de Inicio (`luciernagas.js`) son importantes para el usuario: no quitarlas, reemplazarlas ni apagarlas en más horarios; cualquier escena nueva convive con ellas.

## Cómo trabajar con el usuario
- Escribe en español, usa Android y prefiere respuestas cortas, sin tecnicismos. Para pasos en Supabase o el teléfono, explicarlos uno por uno, muy sencillos.
- Quiere que le avisen cuando algo ya está publicado.
- En trabajos grandes pide dividir entre agentes Haiku y revisar con Sonnet u Opus (skill `equipo-de-agentes`).
- Suele activar `ponytail`: el cambio completo más chico.
- Cuida mucho el diseño y el movimiento: ver capturas antes de publicar (skills `diseno-calido`, `animaciones-fluidas`, `animaciones-web-fluidas`, `diseno-web-movil`).
- Las escenas de `pelis.js` guiñan a películas que les gustan, pero son dibujos propios. `pelis.js` y `pelis.css` se editan directamente.
- Avisos de cambios de la pareja en `cambios.js` (discretos; sin ciclo, pastilla, método ni Privado).

## Skills guardadas
En `.claude/skills/`. Este repositorio es público: no guardar aquí datos personales ni claves.
