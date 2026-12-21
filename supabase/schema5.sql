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
  updated_at timestamptz not null default now()
);
alter table public.cycle_days enable row level security;
alter table public.cycle_settings enable row level security;

-- ¿Esta persona compartió su ciclo con su pareja?
create or replace function public.cycle_shared(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cycle_settings
                 where user_id = owner and share and couple_id = public.my_couple())
$$;
revoke execute on function public.cycle_shared(uuid) from public, anon;
grant execute on function public.cycle_shared(uuid) to authenticated;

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
create policy cycle_del on public.cycle_days for delete to authenticated using (user_id = auth.uid());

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
create policy cyset_del on public.cycle_settings for delete to authenticated using (user_id = auth.uid());

drop trigger if exists cap_rows on public.cycle_days;
create trigger cap_rows before insert on public.cycle_days for each row execute function public.row_cap('1000');

do $$
declare t text;
begin
  foreach t in array array['cycle_days', 'cycle_settings'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Avisos del ciclo (los manda el recordatorio diario de las 9 am). Textos discretos.
create or replace function public.cycle_reminders()
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'America/Monterrey')::date;
begin
  return query
  with starts as (
    select d.user_id, d.couple_id, d.start_date,
      d.start_date - lag(d.start_date) over (partition by d.user_id order by d.start_date) as gap,
      row_number() over (partition by d.user_id order by d.start_date desc) as rn
    from public.cycle_days d
  ), info as (
    select s.user_id, s.couple_id, max(s.start_date) as last_start,
      coalesce(round(avg(s.gap) filter (where s.rn <= 6 and s.gap between 20 and 45))::int, 28) as len
    from starts s group by s.user_id, s.couple_id
  ), nxt as (
    select i.user_id, i.couple_id, i.last_start + i.len as next_start,
      coalesce(cs.share, false) as share, coalesce(cs.remind, true) as remind
    from info i left join public.cycle_settings cs on cs.user_id = i.user_id
  ), cand as (
    select n.couple_id, n.user_id as target, 'ciclo-' || n.user_id || '-ella-' || n.next_start as k,
      'En 2 días podría empezar tu próximo ciclo 🌸' as msg
    from nxt n where n.remind and n.next_start - 2 = today
    union all
    select n.couple_id, m.user_id, 'ciclo-' || n.user_id || '-pareja-' || n.next_start,
      'Recordatorio de cuidado para estos días 💗 Ábrelo en Nosotros'
    from nxt n join public.members m on m.couple_id = n.couple_id and m.user_id <> n.user_id
    where n.share and n.next_start - 1 = today
    union all
    select n.couple_id, m.user_id, 'ciclo-' || n.user_id || '-fase-' || n.next_start,
      'Hay una fase nueva en el calendario 💫'
    from nxt n join public.members m on m.couple_id = n.couple_id and m.user_id <> n.user_id
    where n.share and n.next_start - 19 = today
  ), fresh as (
    insert into public.reminders_sent (couple_id, key, day)
    select cand.couple_id, cand.k, today from cand
    on conflict do nothing
    returning reminders_sent.couple_id, reminders_sent.key
  )
  select s.endpoint, s.p256dh, s.auth, 'Nosotros'::text, cand.msg, cand.k
  from fresh
  join cand on cand.couple_id = fresh.couple_id and cand.k = fresh.key
  join public.push_subs s on s.user_id = cand.target;
end $$;
revoke execute on function public.cycle_reminders() from public, anon, authenticated;

-- El recordatorio diario ahora junta las fechas de siempre y los avisos del ciclo.
do $$
begin
  if not exists (select 1 from pg_proc where proname = 'due_reminders_base' and pronamespace = 'public'::regnamespace) then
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
