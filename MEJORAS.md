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
