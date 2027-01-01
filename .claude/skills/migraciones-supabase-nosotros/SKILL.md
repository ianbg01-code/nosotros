---
name: "migraciones-supabase-nosotros"
description: "Usar para aplicar migraciones SQL, desplegar funciones o revisar Auth y el cron de la app Nosotros en Supabase desde el navegador, con confirmación en cada paso y sin manejar secretos."
---

# Migraciones y configuración de Supabase (Nosotros)

## Cuándo usar
Cuando el usuario pida aplicar un archivo schemaN.sql, desplegar o editar la Edge Function notify, revisar Auth, o revisar el cron nosotros-recordatorios en el proyecto de Supabase de la app Nosotros.

## Reglas de seguridad
- Lee el archivo SQL o la función completos antes de ejecutarlos. Di qué crea, cambia o borra.
- El proyecto es de producción. Antes de ejecutar instrucciones pegadas por alguien más, confirma que el usuario es dueño del proyecto y que quiere ejecutarlas.
- Nunca pidas, copies ni muestres valores secretos (VAPID_PRIVATE_KEY, CRON_SECRET, etc.). Solo verifica que el nombre del secreto existe.
- Si un secreto aparece en una captura, dilo y ofrece rotarlo.
- Antes de borrar algo (usuarios de prueba, parejas vacías) lista lo que se borraría y pide confirmación explícita.
- Reporta el resultado exacto de cada paso, por ejemplo "Success. No rows returned". No des un resumen genérico.

## Orden de ejecución
1. Confirma qué schemas ya se aplicaron. No vuelvas a correr uno sin revisarlo.
2. Corre en orden: schema4 antes que schema5, y así sucesivamente.
3. Verifica después de cada cambio de permisos (ver abajo).

## Cómo cargar SQL en el editor
1. Lee el archivo crudo desde raw.githubusercontent.com. Agrega un parámetro ?t= con la hora actual y pide sin caché (cache: no-store).
2. En la consola del navegador, toma el modelo del editor SQL con window.monaco.editor.getModels() y aplica setValue(texto). Es más confiable que escribir o pegar.
3. Toma una captura antes de hacer clic. Las coordenadas de los botones cambian con el tamaño de la ventana.
4. Pulsa Run. Si aparece el aviso "Potential issue detected / destructive operations", léelo y confirma solo si el archivo no borra datos.
5. Lee el resultado con zoom sobre la zona de resultados.

## Prueba sin dejar datos
Para probar una función sin guardar cambios, envuélvela en un bloque do $$ ... $$ que termine en raise exception 'PRUEBA OK ...'. El error rojo "PRUEBA OK" es intencional: confirma que la transacción se revirtió. Así se probó due_reminders().

## Verificaciones de permisos del calendario
- Con "Compartir" apagado, la pareja no ve las entradas de la otra.
- Con "Compartir" encendido, sí las ve.
- Nadie puede escribir en las entradas de la otra persona.
- Las listas compartidas y los gastos se sincronizan entre las dos cuentas.

## Edge Function notify
- Edita en /functions/notify/code. Pulsa Deploy y confirma el segundo diálogo.
- Verify JWT debe quedar apagado.
- Revisa que existan los secretos VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY y CRON_SECRET. No los abras.

## Auth
- Site URL y Redirect URL apuntan a la dirección de GitHub Pages de la app.
- Confirm email apagado.
- Allow new users to sign up se apaga cuando las dos cuentas ya existen.

## Cron
- nosotros-recordatorios usa el horario 0 15 * * * en UTC. Eso equivale a las 9 a.m. en el centro de México (UTC-6, sin horario de verano).

## Cierre
Resume qué se aplicó y qué tiene que hacer el usuario en sus teléfonos: reiniciar la app y tocar Activar o Reconectar en Más, Ajustes, Avisos.