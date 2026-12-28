-- Nosotros · avisos y seguridad del lado del servidor
-- Correr AL FINAL, después de schema10.sql. Funciona aunque todavía falten schema6 a schema10. Se puede correr más de una vez.
-- IMPORTANTE: si más adelante corren (o repiten) cualquier schema anterior, vuelvan a correr este al final.
-- Si repiten schema5, corran además schema9 (antes de este) para recuperar los avisos nuevos del ciclo.

-- ---------- Teléfonos registrados: direcciones válidas y tope por persona ----------
-- Solo servicios de push conocidos (Google, Apple, Mozilla, Windows). "not valid": no toca las filas que ya existen.
alter table public.push_subs drop constraint if exists push_subs_endpoint_ok;
alter table public.push_subs add constraint push_subs_endpoint_ok check (
  char_length(endpoint) <= 1000 and
  endpoint ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)(:443)?/'
) not valid;
alter table public.push_subs drop constraint if exists push_subs_keys_len;
alter table public.push_subs add constraint push_subs_keys_len check (char_length(p256dh) <= 200 and char_length(auth) <= 100) not valid;

-- seen_at se renueva cada vez que la app vuelve a registrar el teléfono.
alter table public.push_subs add column if not exists seen_at timestamptz not null default now();
create index if not exists push_subs_user on public.push_subs (user_id, seen_at desc);

create or replace function public.push_subs_seen() returns trigger
language plpgsql set search_path = public as $$
begin
  new.seen_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists push_subs_seen on public.push_subs;
create trigger push_subs_seen before insert or update on public.push_subs
  for each row execute function public.push_subs_seen();

-- Cada persona conserva sus 5 registros más recientes. No usa row_cap: ese bloquearía volver a activar.
create or replace function public.push_subs_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.push_subs where endpoint in (
    select s.endpoint from public.push_subs s where s.user_id = new.user_id order by s.seen_at desc offset 5);
  return null;
end $$;
drop trigger if exists push_subs_trim on public.push_subs;
create trigger push_subs_trim after insert on public.push_subs
  for each row execute function public.push_subs_trim();

-- ---------- Límite de avisos al momento (por persona) ----------
-- Tabla interna del servidor: sin reglas (nadie la lee desde la app), una fila por persona y sin cambios en vivo.
create table if not exists public.notify_hits (
  user_id uuid primary key references auth.users on delete cascade,
  minute timestamptz not null,
  n_minute int not null,
  day date not null,
  n_day int not null
);
alter table public.notify_hits enable row level security;
revoke all on public.notify_hits from public, anon, authenticated;

-- Cuenta un envío de quien llama. false = ya van demasiados (15 por minuto o 300 al día).
create or replace function public.notify_allow() returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_minute timestamptz := date_trunc('minute', now());
  v_day date := (now() at time zone 'America/Monterrey')::date;
  ok boolean;
begin
  if auth.uid() is null then return false; end if;
  insert into public.notify_hits as h (user_id, minute, n_minute, day, n_day)
  values (auth.uid(), v_minute, 1, v_day, 1)
  on conflict (user_id) do update set
    n_minute = case when h.minute = v_minute then least(h.n_minute + 1, 1000) else 1 end,
    n_day = case when h.day = v_day then least(h.n_day + 1, 1000) else 1 end,
    minute = v_minute, day = v_day
  returning h.n_minute <= 15 and h.n_day <= 300 into ok;
  return ok;
end $$;
revoke execute on function public.notify_allow() from public, anon;
grant execute on function public.notify_allow() to authenticated;

-- ---------- Si un aviso no salió, se desmarca para reintentarlo ----------
-- Solo desmarca si a esa pareja no le llegó a NINGÚN teléfono (así no se repite en los que sí).
create or replace function public.reminder_release(p_tag text, p_failed text[], p_ok text[] default '{}') returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.reminders_sent r
  where (r.key = p_tag or 'rec-' || r.key = p_tag)
    and r.day >= (now() at time zone 'America/Monterrey')::date - 1
    and r.couple_id in (select s.couple_id from public.push_subs s where s.endpoint = any(p_failed))
    and r.couple_id not in (select s.couple_id from public.push_subs s where s.endpoint = any(p_ok));
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.reminder_release(text, text[], text[]) from public, anon, authenticated;
grant execute on function public.reminder_release(text, text[], text[]) to service_role;

-- ---------- Rutina: se puede apagar y ya no insiste si la dejaron de usar ----------
-- Solo si ya existen schema7 y schema8 (si no, no hay aviso de rutina que cambiar).
do $do$
begin
  if to_regclass('public.reminder_prefs') is null or to_regclass('public.routine_items') is null then
    raise notice 'Sin rutina o sin preferencias de avisos todavía: corre schema6 a schema8 y repite schema11';
    return;
  end if;

  alter table public.reminder_prefs add column if not exists routine_daily boolean not null default true;

  execute $f$
  create or replace function public.routine_reminders(p_today date default null)
  returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
  language plpgsql security definer set search_path = public as $$
  declare
    today date := coalesce(p_today, (now() at time zone 'America/Monterrey')::date);
  begin
    return query
    with cand as (
      select m.couple_id, m.user_id as target, 'rut-' || m.user_id as k
      from public.members m
      where not exists (select 1 from public.reminder_prefs p where p.user_id = m.user_id and not p.routine_daily)
        -- Quedan pasos de la mañana sin marcar (a las 9 am los de la noche todavía no tocan).
        and exists (select 1 from public.routine_items i
                    where i.couple_id = m.couple_id and i.slot = 'manana'
                      and not exists (select 1 from public.routine_checks c
                                      where c.item_id = i.id and c.user_id = m.user_id and c.day = today))
        -- Marcó algo en las últimas dos semanas, o hay pasos recién creados.
        and (exists (select 1 from public.routine_checks c where c.user_id = m.user_id and c.day >= today - 14)
             or exists (select 1 from public.routine_items i
                        where i.couple_id = m.couple_id and i.created_at >= (today - 14)::timestamptz))
    ), deliverable as (
      select cand.* from cand
      where exists (select 1 from public.push_subs ps where ps.user_id = cand.target)
    ), fresh as (
      insert into public.reminders_sent (couple_id, key, day)
      select d.couple_id, d.k, today from deliverable d
      on conflict do nothing
      returning reminders_sent.couple_id, reminders_sent.key
    )
    select s.endpoint, s.p256dh, s.auth, 'Nosotros'::text, 'Tu rutina de hoy te espera ✨'::text, 'rec-' || d.k
    from fresh
    join deliverable d on d.couple_id = fresh.couple_id and d.k = fresh.key
    join public.push_subs s on s.user_id = d.target;
  end $$
  $f$;
  revoke execute on function public.routine_reminders(date) from public, anon, authenticated;
end $do$;

-- ---------- El recordatorio diario ----------
-- Si nunca se corrió schema5, se guarda aquí la versión de fechas (mismo nombre que usa schema5).
do $$
begin
  if to_regprocedure('public.due_reminders_base()') is null then
    alter function public.due_reminders() rename to due_reminders_base;
  end if;
end $$;
revoke execute on function public.due_reminders_base() from public, anon, authenticated;

-- La función "notify" llama a notify_due(): los schema anteriores no la pisan, aunque se repitan.
-- Junta lo que exista; si una parte falla, las demás salen igual (y esa parte no queda marcada como enviada).
create or replace function public.notify_due()
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = public as $$
declare fn text;
begin
  delete from public.reminders_sent r where r.day < (now() at time zone 'America/Monterrey')::date - 60;
  foreach fn in array array['due_reminders_base', 'cycle_reminders', 'tradition_reminders', 'voucher_reminders', 'routine_reminders'] loop
    continue when to_regproc('public.' || fn) is null;
    begin
      -- El texto viejo del ciclo (schema5) se cambia por uno que no revela nada en la pantalla bloqueada.
      return query execute format(
        'select r.endpoint, r.p256dh, r.auth, r.title, case when r.body = %L then %L else r.body end, r.tag from public.%I() r',
        'En 2 días podría empezar tu próximo ciclo 🌸', 'Revisa tu calendario en estos días 🌸', fn);
    exception when others then
      raise warning 'notify_due: falló %: %', fn, sqlerrm;
    end;
  end loop;
end $$;
revoke execute on function public.notify_due() from public, anon, authenticated;
grant execute on function public.notify_due() to service_role;

create or replace function public.due_reminders()
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language sql security definer set search_path = public as $$
  select * from public.notify_due()
$$;
revoke execute on function public.due_reminders() from public, anon, authenticated;
grant execute on function public.due_reminders() to service_role;

-- ---------- Pareja: máximo dos personas, aunque dos se unan al mismo tiempo ----------
create or replace function public.members_max_two() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.couples where id = new.couple_id for update;
  if (select count(*) from public.members where couple_id = new.couple_id) >= 2 then
    raise exception 'Esa pareja ya está completa';
  end if;
  return new;
end $$;
drop trigger if exists members_max_two on public.members;
create trigger members_max_two before insert on public.members
  for each row execute function public.members_max_two();

-- El código de invitación no se puede cambiar desde la app.
create or replace function public.couples_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then
    new.id := old.id; new.code := old.code; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists couples_guard on public.couples;
create trigger couples_guard before update on public.couples
  for each row execute function public.couples_guard();

-- ---------- Sin sesión no se ejecuta ninguna función con permisos elevados ----------
-- "revoke ... from anon" solo no bastaba: el permiso venía de PUBLIC. Quien tenía permiso con sesión, lo conserva.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, has_function_privilege('authenticated', p.oid, 'execute') as con_sesion
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.con_sesion then execute format('grant execute on function %s to authenticated', f.sig); end if;
    execute format('grant execute on function %s to service_role', f.sig); -- el servidor (avisos programados) no pierde acceso
  end loop;
end $$;
