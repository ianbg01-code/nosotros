-- schema13: arreglos de la auditoría de seguridad (diciembre 2026).
-- Se corre en el SQL Editor DESPUÉS de schema12.sql. Es idempotente: se puede correr otra vez sin problema.
-- Si se vuelve a correr cualquier schema anterior, después se corren otra vez 11, 12 y 13.
-- No borra datos de la app.

-- ---------- 1. Fechas dentro de un rango normal ----------
-- Una fecha "infinita" o de hace miles de años hacía fallar los recordatorios diarios de TODAS las parejas.
-- "not valid": aplica a lo nuevo y no revisa lo que ya existe (así este archivo nunca falla por un dato viejo).
alter table public.events drop constraint if exists events_fecha_normal;
alter table public.events add constraint events_fecha_normal
  check (date between date '1900-01-01' and date '2200-12-31') not valid;

alter table public.couples drop constraint if exists couples_inicio_normal;
alter table public.couples add constraint couples_inicio_normal
  check (start_date is null or start_date between date '1900-01-01' and date '2200-12-31') not valid;

alter table public.letters drop constraint if exists letters_apertura_normal;
alter table public.letters add constraint letters_apertura_normal
  check (open_at is null or open_at between timestamptz '2000-01-01 00:00+00' and timestamptz '2200-12-31 00:00+00') not valid;

alter table public.cycle_days drop constraint if exists cycle_days_fecha_normal;
alter table public.cycle_days add constraint cycle_days_fecha_normal
  check (start_date between date '1990-01-01' and date '2200-12-31') not valid;

alter table public.cycle_predictions drop constraint if exists cycle_predictions_rango_normal;
alter table public.cycle_predictions add constraint cycle_predictions_rango_normal
  check (cycle_start between date '1990-01-01' and date '2200-12-31'
     and lo >= cycle_start - 30 and hi <= cycle_start + 200
     and (ovu is null or ovu between cycle_start - 30 and cycle_start + 200)) not valid;

-- Por si quedara algún dato raro de antes: los avisos se saltan las fechas que no son finitas.
create or replace function public.next_yearly(d date, from_day date) returns date
language sql immutable as $$
  select case when not isfinite(d) or not isfinite(from_day) then null
    when x >= from_day then x
    else (d + make_interval(years => (extract(year from from_day)::int + 1 - extract(year from d)::int)))::date end
  from (select case when isfinite(d) and isfinite(from_day)
    then (d + make_interval(years => (extract(year from from_day)::int - extract(year from d)::int)))::date end as x) s
$$;
revoke execute on function public.next_yearly(date, date) from anon;

-- ---------- 2. Límites que no dependen de lo que mande el teléfono ----------
-- activity: el límite de 300 al día contaba con una hora que mandaba el teléfono (se podía poner una fecha vieja).
create or replace function public.activity_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now();
  if (select count(*) from public.activity where user_id = new.user_id and created_at > now() - interval '1 day') >= 300 then
    raise exception 'Muchos toques por hoy, descansa un ratito';
  end if;
  return new;
end $$;
revoke execute on function public.activity_rate() from public, anon, authenticated;

-- answers: la hora de la respuesta la pone el servidor; solo se responde la pregunta de ayer, hoy o mañana.
create or replace function public.answers_hora() returns trigger
language plpgsql set search_path = public as $$
declare hoy date := (now() at time zone 'America/Monterrey')::date;
begin
  new.created_at := now();
  if new.qday < hoy - 1 or new.qday > hoy + 1 then
    raise exception 'Esa pregunta ya no se puede responder';
  end if;
  return new;
end $$;
revoke execute on function public.answers_hora() from public, anon, authenticated;
drop trigger if exists answers_hora on public.answers;
create trigger answers_hora before insert on public.answers for each row execute function public.answers_hora();

-- vales: las fechas de creación y de canje no se pueden reescribir.
create or replace function public.vouchers_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.text is distinct from old.text or new.user_id is distinct from old.user_id
     or new.to_user is distinct from old.to_user or new.couple_id is distinct from old.couple_id then
    raise exception 'Solo se puede cambiar el estado del vale';
  end if;
  new.created_at := old.created_at;
  new.redeemed_at := old.redeemed_at;
  if new.status is not distinct from old.status then return new; end if;
  if old.status = 'disponible' and new.status = 'canjeado' and auth.uid() = old.to_user then
    new.redeemed_at := now();
  elsif old.status = 'canjeado' and new.status = 'cumplido' and auth.uid() = old.user_id then
    null;
  else
    raise exception 'Cambio de estado no permitido';
  end if;
  return new;
end $$;
revoke execute on function public.vouchers_guard() from public, anon, authenticated;

-- ---------- 3. Fotos: solo quien la subió la borra ----------
-- La regla de Storage ya era así (schema8), pero la fila se podía borrar por la tabla o "adueñarse" cambiando user_id.
drop policy if exists photos_del on public.photos;
create policy photos_del on public.photos for delete to authenticated
  using (couple_id = public.my_couple() and user_id = auth.uid());
create or replace function public.photos_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  new.user_id := old.user_id; new.path := old.path; new.couple_id := old.couple_id;
  return new;
end $$;
revoke execute on function public.photos_guard() from public, anon, authenticated;
drop trigger if exists photos_guard on public.photos;
create trigger photos_guard before update on public.photos for each row execute function public.photos_guard();

-- Audios: lo mismo que schema8, por si se volvió a correr schema6 o schema6y7 (traían la regla vieja).
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'objects' and column_name = 'owner_id') then
    drop policy if exists nosotros_voz_del on storage.objects;
    create policy nosotros_voz_del on storage.objects for delete to authenticated
      using (bucket_id = 'voz' and owner_id = auth.uid()::text and (storage.foldername(name))[1] = public.my_couple()::text);
    drop policy if exists nosotros_fotos_del on storage.objects;
    create policy nosotros_fotos_del on storage.objects for delete to authenticated
      using (bucket_id = 'fotos' and owner_id = auth.uid()::text and (storage.foldername(name))[1] = public.my_couple()::text);
  end if;
end $$;

-- ---------- 4. Rutina: la pareja ve cuántos pasos llevas, no cuáles ----------
drop policy if exists routine_checks_read on public.routine_checks;
create policy routine_checks_read on public.routine_checks for select to authenticated using (user_id = auth.uid());
-- Cuántos pasos marcó la pareja cada día (desde p_from). Solo números.
create or replace function public.routine_partner(p_from date)
returns table (day date, n int)
language sql stable security definer set search_path = public as $$
  select c.day, count(*)::int
  from public.routine_checks c
  where c.couple_id = public.my_couple() and c.user_id <> auth.uid() and c.day >= p_from
  group by c.day
$$;
revoke execute on function public.routine_partner(date) from public, anon;
grant execute on function public.routine_partner(date) to authenticated;

-- ---------- 5. Cambios en vivo que no respetaban los permisos ----------
-- Al borrar, Supabase avisa en vivo con la llave de la fila sin revisar quién puede verla. En estas tablas la llave
-- trae datos del ciclo (días, inicio, método) o dice qué deseo se marcó como comprado. Se quitan del "en vivo":
-- el ciclo sigue llegando por cycle_settings (se "toca" al cambiar algo compartido).
do $$
declare t text;
begin
  foreach t in array array['cycle_logs', 'cycle_predictions', 'wish_bought'] loop
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;
end $$;
drop trigger if exists cycle_predictions_bump on public.cycle_predictions;
create trigger cycle_predictions_bump after insert or update or delete on public.cycle_predictions
  for each row execute function public.cycle_log_bump();

-- ---------- 6. Código de pareja ----------
-- Los códigos nuevos son más largos (10 caracteres) y, en cuanto la pareja está completa, el código cambia:
-- quien tuviera el código viejo ya no puede usarlo (por ejemplo, alguien cuya cuenta se borró).
alter table public.couples alter column code set default upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 10));

create or replace function public.couples_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and coalesce(current_setting('nosotros.cambia_codigo', true), '') <> '1' then
    new.id := old.id; new.code := old.code; new.created_at := old.created_at;
  end if;
  return new;
end $$;

create or replace function public.join_couple(p_code text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'Ya tienes pareja en la app'; end if;
  select id into cid from public.couples where code = upper(trim(p_code));
  if cid is null then raise exception 'Ese código no existe'; end if;
  if (select count(*) from public.members where couple_id = cid) >= 2 then raise exception 'Esa pareja ya está completa'; end if;
  insert into public.members (user_id, couple_id, name) values (auth.uid(), cid, trim(p_name));
  -- Ya son dos: el código se cambia para que nadie más lo use.
  perform set_config('nosotros.cambia_codigo', '1', true);
  update public.couples set code = upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 10)) where id = cid;
  perform set_config('nosotros.cambia_codigo', '', true);
end $$;
revoke execute on function public.join_couple(text, text) from public, anon;
grant execute on function public.join_couple(text, text) to authenticated;

-- Las parejas que ya están completas también cambian su código (el de 8 caracteres ya no sirve).
do $$
begin
  perform set_config('nosotros.cambia_codigo', '1', true);
  update public.couples c set code = upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 10))
  where length(c.code) < 10 and (select count(*) from public.members m where m.couple_id = c.id) >= 2;
  perform set_config('nosotros.cambia_codigo', '', true);
end $$;

-- ---------- 7. Avisos discretos en la pantalla bloqueada ----------
-- Los recordatorios de fechas y tradiciones decían el nombre que escribieron ("Hoy: <nombre>").
-- Ahora dicen solo que hay algo; el nombre se ve dentro de la app. Igual que antes, si una parte falla las demás salen.
create or replace function public.notify_due()
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = public as $$
declare fn text;
begin
  delete from public.reminders_sent r where r.day < (now() at time zone 'America/Monterrey')::date - 60;
  foreach fn in array array['due_reminders_base', 'cycle_reminders', 'tradition_reminders', 'voucher_reminders', 'routine_reminders'] loop
    continue when to_regproc('public.' || fn) is null;
    begin
      return query execute format(
        $q$select r.endpoint, r.p256dh, r.auth, r.title,
          case
            when r.body = %L then %L
            when r.tag like 'rec-trad%%' and r.body like 'Hoy:%%' then 'Hoy toca una de sus tradiciones 🎉'
            when r.tag like 'rec-trad%%' and r.body like 'Mañana:%%' then 'Mañana toca una de sus tradiciones 🎉'
            when r.tag like 'rec-ev%%' and r.body like 'Hoy:%%' then 'Hoy es una de sus fechas especiales 🎉'
            when r.tag like 'rec-ev%%' and r.body like 'Mañana:%%' then 'Mañana es una de sus fechas especiales 🎉'
            else r.body
          end, r.tag from public.%I() r$q$,
        'En 2 días podría empezar tu próximo ciclo 🌸', 'Revisa tu calendario en estos días 🌸', fn);
    exception when others then
      raise warning 'notify_due: falló %: %', fn, sqlerrm;
    end;
  end loop;
end $$;
revoke execute on function public.notify_due() from public, anon, authenticated;
grant execute on function public.notify_due() to service_role;
