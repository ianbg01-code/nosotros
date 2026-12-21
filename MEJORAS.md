# Mejoras posibles (revisión por agentes, solo lectura)

Orden: dentro de cada área, de mayor a menor prioridad. Estado: [ ] pendiente, [x] hecho.
Esfuerzo S/M/L. "Confirmado" = verificado leyendo el código; "hipótesis" = sin ejecutar.

## A. Bugs y robustez
- [ ] A1 (S, alto, confirmado) `sw.js:28`: el fetch handler está vacío, sin caché offline. Cachear el shell con **network-first** (para que tras publicar se vea la versión nueva) y sin cachear llamadas a supabase.co.
- [ ] A2 (S, medio, hipótesis) `app.js` ~123 `subscribe()`: reintento realtime cada 3 s fijos con `loadAll`. Poner backoff exponencial y no reintentar si `navigator.onLine === false` (escuchar `online`).
- [ ] A3 (S, medio, hipótesis) `app.js` `boot()`: error de red al abrir = pantalla de error sin reintento. Reintento automático corto y confirmar que el botón de `s-error` vuelve a llamar `boot()`.
- [ ] A4 (M, medio, hipótesis) `refreshSoon()` llama `renderAll()` con hoja abierta y puede pisar lo que se escribe. Diferir el render si hay hoja abierta.
- [ ] A5 (M, medio, confirmado en políticas) Storage permite que cualquiera de la pareja borre fotos/audios ajenos (`schema2.sql` fotos, `schema6.sql` voz) aunque las tablas solo dejan al dueño. Exigir que el objeto sea del propio usuario.
- [ ] A6 (S, bajo-medio, hipótesis) `extras.js:90-101` `uploadPhoto`: si falla la miniatura solo hace `console.warn`; usar la foto grande como respaldo.
- [ ] A7 (S, bajo, confirmado) `my_couple()` sin `revoke execute ... from public, anon` (`schema.sql:24`). Agregarlo en schema8 (las políticas corren como authenticated).
- [ ] A8 (S, bajo, confirmado) `app.js` `loadAll()`: `rpc('streak')` sin revisar error; si falla se muestra 0. Conservar el valor anterior.

## B. Accesibilidad, estética y rendimiento PWA
Ya está bien (no repetir): safe-area, inputs de 16px, teclado con `interactive-widget`, aria en sheet/toast, Escape, movimiento reducido y hover con `(hover:hover)`.
- [ ] B1 (S, alto, hipótesis) Versión nueva tras publicar: `index.html` carga `styles.css`, `cuidado.css` y `app.js` sin `?v=`. Pages puede cachear ~10 min y la PWA en iPhone puede quedarse con la vieja. Agregar `?v=<versión>` a esos enlaces (los módulos importados se versionan desde `app.js`) o un `APP_VERSION`. Va junto con A1 (service worker network-first).
- [ ] B2 (S, medio, confirmado) `.buy` mide 36px (`styles.css`): subir a 44px.
- [ ] B3 (S, medio) Barra inferior 12px y 11px en ≤360px: subir a 12–13px.
- [ ] B4 (S, medio) Iconos PNG pesados: `icon-512.png` ~180 KB, `icon-maskable-512.png` ~189 KB. Comprimir (no es código).
- [ ] B5 (S, bajo) `index.html:339` visor de foto con `alt=""`: poner alt genérico actualizado por JS.
- [ ] B6 (S, bajo) Revisar que `.beat` (`styles.css:17`) y `#s-loading` queden cubiertos por `prefers-reduced-motion`.
- [ ] B7 (S, bajo, hipótesis) `aria-current` de la barra inferior quizá no se actualiza al cambiar de pestaña (`index.html:283`, `app.js`).
