-- Nosotros · fase 1
-- Pégalo completo en Supabase → SQL Editor → New query → Run.
-- Se puede correr más de una vez sin romper nada.

create extension if not exists pgcrypto;

-- Pareja: una fila por pareja. El código sirve para que la segunda persona se una.
create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  code text unique not null default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  start_date date,
  created_at timestamptz not null default now()
);

-- Miembros: cada cuenta pertenece a una sola pareja, y una pareja tiene 2 miembros como máximo.
create table if not exists public.members (
  user_id uuid primary key references auth.users on delete cascade,
  couple_id uuid not null references public.couples on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  created_at timestamptz not null default now()
);

-- La pareja de quien hace la consulta. Todas las reglas se apoyan en esto.
create or replace function public.my_couple() returns uuid
language sql stable security definer set search_path = public as $$
  select couple_id from public.members where user_id = auth.uid()
$$;

create table if not exists public.moods (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  mood text not null check (char_length(mood) <= 30),
  updated_at timestamptz not null default now()
);

create table if not exists public.activity (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('mood', 'ping')),
  value text not null check (char_length(value) <= 30),
  created_at timestamptz not null default now()
);
create index if not exists activity_couple_time on public.activity (couple_id, created_at desc);

create table if not exists public.phrases (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  text text not null check (char_length(text) between 1 and 200),
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  date date not null,
  yearly boolean not null default true,
  created_at timestamptz not null default now()
);

-- Teléfonos que reciben notificaciones.
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Seguridad: cada tabla cerrada; solo se ve y se cambia lo de su propia pareja.
alter table public.couples enable row level security;
alter table public.members enable row level security;
alter table public.moods enable row level security;
alter table public.activity enable row level security;
alter table public.phrases enable row level security;
alter table public.events enable row level security;
alter table public.push_subs enable row level security;

drop policy if exists couples_read on public.couples;
drop policy if exists couples_edit on public.couples;
create policy couples_read on public.couples for select to authenticated using (id = public.my_couple());
create policy couples_edit on public.couples for update to authenticated using (id = public.my_couple()) with check (id = public.my_couple());

drop policy if exists members_read on public.members;
drop policy if exists members_edit on public.members;
create policy members_read on public.members for select to authenticated using (couple_id = public.my_couple());
create policy members_edit on public.members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());

drop policy if exists moods_read on public.moods;
drop policy if exists moods_add on public.moods;
drop policy if exists moods_edit on public.moods;
create policy moods_read on public.moods for select to authenticated using (couple_id = public.my_couple());
create policy moods_add on public.moods for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy moods_edit on public.moods for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());

drop policy if exists activity_read on public.activity;
drop policy if exists activity_add on public.activity;
create policy activity_read on public.activity for select to authenticated using (couple_id = public.my_couple());
create policy activity_add on public.activity for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());

drop policy if exists phrases_read on public.phrases;
drop policy if exists phrases_add on public.phrases;
drop policy if exists phrases_del on public.phrases;
create policy phrases_read on public.phrases for select to authenticated using (couple_id = public.my_couple());
create policy phrases_add on public.phrases for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy phrases_del on public.phrases for delete to authenticated using (couple_id = public.my_couple());

drop policy if exists events_read on public.events;
drop policy if exists events_add on public.events;
drop policy if exists events_del on public.events;
create policy events_read on public.events for select to authenticated using (couple_id = public.my_couple());
create policy events_add on public.events for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy events_del on public.events for delete to authenticated using (couple_id = public.my_couple());

drop policy if exists push_read on public.push_subs;
drop policy if exists push_add on public.push_subs;
drop policy if exists push_edit on public.push_subs;
drop policy if exists push_del on public.push_subs;
create policy push_read on public.push_subs for select to authenticated using (couple_id = public.my_couple());
create policy push_add on public.push_subs for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy push_edit on public.push_subs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy push_del on public.push_subs for delete to authenticated using (couple_id = public.my_couple());

-- Crear la pareja (primera persona). Devuelve el código para invitar.
create or replace function public.create_couple(p_name text, p_start date) returns text
language plpgsql security definer set search_path = public as $$
declare c public.couples;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'Ya tienes pareja en la app'; end if;
  insert into public.couples (start_date) values (p_start) returning * into c;
  insert into public.members (user_id, couple_id, name) values (auth.uid(), c.id, trim(p_name));
  return c.code;
end $$;

-- Unirse con el código (segunda persona).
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
end $$;

-- Racha: días seguidos con algún ánimo o toque de cualquiera de los dos.
create or replace function public.streak(tz text default 'America/Monterrey') returns int
language sql stable security invoker set search_path = public as $$
  with d as (
    select distinct (created_at at time zone tz)::date as day from public.activity where couple_id = public.my_couple()
  ), a as (
    select case when exists (select 1 from d where day = (now() at time zone tz)::date)
      then (now() at time zone tz)::date else (now() at time zone tz)::date - 1 end as anchor
  ), g as (
    select day, row_number() over (order by day desc) as rn from d, a where day <= a.anchor
  )
  select count(*)::int from g, a where g.day = a.anchor - (g.rn - 1)::int
$$;

revoke execute on function public.create_couple(text, date) from anon;
revoke execute on function public.join_couple(text, text) from anon;
revoke execute on function public.streak(text) from anon;

-- Cambios en vivo (sin recargar la app).
do $$
declare t text;
begin
  foreach t in array array['couples', 'members', 'moods', 'activity', 'phrases', 'events'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
