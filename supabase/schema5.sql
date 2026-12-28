-- Nosotros · calendario del ciclo
-- Correr después de schema4.sql. Se puede correr más de una vez.
-- Quien registra su ciclo es la única que puede escribirlo. Su pareja solo lo ve si ella activa "Compartir".

create table if not exists public.cycle_days (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  start_date date not null,
  end_date date check (end_date is null or (end_date >= start_date and end_date <= start_date + 15)),
  created_at timestamptz not null default now(),
  unique (user_id, start_date)
);

create table if not exists public.cycle_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  share boolean not null default false,
  remind boolean not null default true,
  notify_fertile boolean not null default false,
  tz text not null default 'America/Monterrey',
  updated_at timestamptz not null default now()
);

-- Migraciones idempotentes para instalaciones previas de schema5.sql.
alter table public.cycle_settings add column if not exists notify_fertile boolean not null default false;
alter table public.cycle_settings add column if not exists tz text not null default 'America/Monterrey';

alter table public.cycle_days enable row level security;
alter table public.cycle_settings enable row level security;

-- ¿Esta persona compartió su ciclo con su pareja?
create or replace function public.cycle_shared(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.cycle_settings
    where user_id = owner and share and couple_id = public.my_couple()
  )
$$;
revoke execute on function public.cycle_shared(uuid) from public, anon;
grant execute on function public.cycle_shared(uuid) to authenticated;

-- Normaliza zona horaria y actualiza updated_at en cycle_settings.
create or replace function public.cycle_settings_before_write() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.tz is null or not exists (select 1 from pg_timezone_names where name = new.tz) then
    new.tz := 'America/Monterrey';
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.cycle_settings_before_write() from public, anon, authenticated;

drop trigger if exists cycle_settings_touch on public.cycle_settings;
create trigger cycle_settings_touch
  before insert or update on public.cycle_settings
  for each row execute function public.cycle_settings_before_write();

-- Impide fechas futuras en cycle_days usando la zona horaria guardada (o America/Monterrey).
create or replace function public.check_cycle_day_dates() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_tz text;
  v_today date;
begin
  select tzn.name into v_tz
  from public.cycle_settings cs
  join pg_timezone_names tzn on tzn.name = cs.tz
  where cs.user_id = new.user_id;

  v_today := (now() at time zone coalesce(v_tz, 'America/Monterrey'))::date;

  if new.start_date > v_today then
    raise exception 'La fecha de inicio no puede ser futura' using errcode = '23514';
  end if;
  if new.end_date is not null and new.end_date > v_today then
    raise exception 'La fecha de término no puede ser futura' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.check_cycle_day_dates() from public, anon, authenticated;

drop trigger if exists cycle_days_check_dates on public.cycle_days;
create trigger cycle_days_check_dates
  before insert or update on public.cycle_days
  for each row execute function public.check_cycle_day_dates();

drop policy if exists cycle_read on public.cycle_days;
drop policy if exists cycle_add on public.cycle_days;
drop policy if exists cycle_edit on public.cycle_days;
drop policy if exists cycle_del on public.cycle_days;
create policy cycle_read on public.cycle_days for select to authenticated
  using (user_id = auth.uid() or (couple_id = public.my_couple() and public.cycle_shared(user_id)));
create policy cycle_add on public.cycle_days for insert to authenticated
  with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy cycle_edit on public.cycle_days for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy cycle_del on public.cycle_days for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists cyset_read on public.cycle_settings;
drop policy if exists cyset_add on public.cycle_settings;
drop policy if exists cyset_edit on public.cycle_settings;
drop policy if exists cyset_del on public.cycle_settings;
create policy cyset_read on public.cycle_settings for select to authenticated
  using (user_id = auth.uid() or (couple_id = public.my_couple() and share));
create policy cyset_add on public.cycle_settings for insert to authenticated
  with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy cyset_edit on public.cycle_settings for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy cyset_del on public.cycle_settings for delete to authenticated
  using (user_id = auth.uid());

drop trigger if exists cap_rows on public.cycle_days;
create trigger cap_rows before insert on public.cycle_days
  for each row execute function public.row_cap('1000');

do $$
declare t text;
begin
  foreach t in array array['cycle_days', 'cycle_settings'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Avisos del ciclo (los manda el recordatorio diario de las 9 am). Textos discretos.
create or replace function public.cycle_reminders()
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = public as $$
begin
  return query
  with starts as (
    select d.user_id, d.couple_id, d.start_date,
      d.start_date - lag(d.start_date) over (partition by d.user_id, d.couple_id order by d.start_date) as gap
    from public.cycle_days d
  ), valid_gaps as (
    select s.user_id, s.couple_id, s.gap,
      row_number() over (partition by s.user_id, s.couple_id order by s.start_date desc) as grn
    from starts s
    where s.gap between 20 and 45
  ), last_info as (
    select s.user_id, s.couple_id, max(s.start_date) as last_start
    from starts s
    group by s.user_id, s.couple_id
  ), avg_len as (
    select g.user_id, g.couple_id, round(avg(g.gap))::int as len
    from valid_gaps g
    where g.grn <= 6
    group by g.user_id, g.couple_id
  ), info as (
    select l.user_id, l.couple_id, l.last_start, coalesce(a.len, 28) as len
    from last_info l
    left join avg_len a on a.user_id = l.user_id and a.couple_id = l.couple_id
  ), nxt as (
    select i.user_id, i.couple_id, i.last_start + i.len as next_start,
      coalesce(cs.share, false) as share,
      coalesce(cs.remind, true) as remind,
      coalesce(cs.notify_fertile, false) as notify_fertile,
      (now() at time zone coalesce(tzn.name, 'America/Monterrey'))::date as today
    from info i
    left join public.cycle_settings cs on cs.user_id = i.user_id
    left join pg_timezone_names tzn on tzn.name = cs.tz
  ), cand as (
    select n.couple_id, n.user_id as target, n.today,
      'ciclo-' || n.user_id || '-ella-' || n.next_start as k,
      'En 2 días podría empezar tu próximo ciclo 🌸' as msg
    from nxt n where n.remind and n.next_start - 2 = n.today
    union all
    select n.couple_id, m.user_id, n.today,
      'ciclo-' || n.user_id || '-pareja-' || n.next_start,
      'Recordatorio de cuidado para estos días 💗 Ábrelo en Nosotros'
    from nxt n join public.members m on m.couple_id = n.couple_id and m.user_id <> n.user_id
    where n.share and n.next_start - 1 = n.today
    union all
    select n.couple_id, m.user_id, n.today,
      'ciclo-' || n.user_id || '-fase-' || n.next_start,
      'Hay una fase nueva en el calendario 💫'
    from nxt n join public.members m on m.couple_id = n.couple_id and m.user_id <> n.user_id
    where n.share and n.notify_fertile and n.next_start - 19 = n.today
  ), deliverable as (
    select cand.*
    from cand
    where exists (select 1 from public.push_subs ps where ps.user_id = cand.target)
  ), fresh as (
    insert into public.reminders_sent (couple_id, key, day)
    select d.couple_id, d.k, d.today from deliverable d
    on conflict do nothing
    returning reminders_sent.couple_id, reminders_sent.key
  )
  select s.endpoint, s.p256dh, s.auth, 'Nosotros'::text, d.msg, d.k
  from fresh
  join deliverable d on d.couple_id = fresh.couple_id and d.k = fresh.key
  join public.push_subs s on s.user_id = d.target;
end $$;
revoke execute on function public.cycle_reminders() from public, anon, authenticated;

-- El recordatorio diario ahora junta las fechas de siempre y los avisos del ciclo.
-- Ojo: si vuelven a correr este archivo, después corran schema9.sql y al final schema11.sql.
do $$
begin
  if not exists (
    select 1 from pg_proc
    where proname = 'due_reminders_base' and pronamespace = 'public'::regnamespace
  ) then
    alter function public.due_reminders() rename to due_reminders_base;
  end if;
end $$;
revoke execute on function public.due_reminders_base() from public, anon, authenticated;

create or replace function public.due_reminders()
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language sql security definer set search_path = public as $$
  select * from public.due_reminders_base()
  union all
  select * from public.cycle_reminders()
$$;
revoke execute on function public.due_reminders() from public, anon, authenticated;
grant execute on function public.due_reminders() to service_role;
