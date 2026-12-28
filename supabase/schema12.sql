-- Nosotros · seguridad extra (revisión de RLS, mayo)
-- Correr AL FINAL, después de schema11.sql. Es idempotente: se puede correr más de una vez.
-- IMPORTANTE: si más adelante corren (o repiten) cualquier schema anterior, vuelvan a correr este al final.

-- ---------- Teléfonos: cada persona borra solo sus propios registros ----------
-- Antes, cualquiera de la pareja podía borrar los teléfonos de la otra (push_del filtraba solo por pareja).
-- La app solo borra su propio endpoint (app.js), así que no cambia nada para el uso normal.
drop policy if exists push_del on public.push_subs;
create policy push_del on public.push_subs for delete to authenticated using (user_id = auth.uid());

-- ---------- Topes de filas que faltaban (cada pareja) ----------
-- Son tablas con una fila por persona y día, o por pregunta, pero igual llevan tope como el resto de la app.
-- Los topes son holgados: una pareja normal nunca los alcanza.
drop trigger if exists cap_rows on public.answers;
create trigger cap_rows before insert on public.answers for each row execute function public.row_cap('5000');

drop trigger if exists cap_rows on public.quiz_a;
create trigger cap_rows before insert on public.quiz_a for each row execute function public.row_cap('5000');

drop trigger if exists cap_rows on public.quiz_guess;
create trigger cap_rows before insert on public.quiz_guess for each row execute function public.row_cap('5000');

drop trigger if exists cap_rows on public.wish_bought;
create trigger cap_rows before insert on public.wish_bought for each row execute function public.row_cap('2000');
