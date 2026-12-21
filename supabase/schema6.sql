-- Nosotros · cuidado: manual de uso y check-in semanal
-- Correr después de schema5.sql. Se puede correr más de una vez.

-- Manual de uso: una ficha por persona. Cada quien edita solo la suya; la pareja la lee.
create table if not exists public.manuals (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  calma text not null default '' check (char_length(calma) <= 200),
  molesta text not null default '' check (char_length(molesta) <= 200),
  consuelo text not null default '' check (char_length(consuelo) <= 200),
  comida text not null default '' check (char_length(comida) <= 200),
  updated_at timestamptz not null default now()
);

-- Check-in semanal: una entrada por persona por semana (week = lunes, hora de Monterrey).
create table if not exists public.checkins (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  week date not null check (extract(isodow from week) = 1),
  semana text not null check (char_length(semana) between 1 and 400),
  necesito text not null check (char_length(necesito) between 1 and 400),
  agradezco text not null check (char_length(agradezco) between 1 and 400),
  updated_at timestamptz not null default now(),
  primary key (user_id, week)
);

alter table public.manuals enable row level security;
alter table public.checkins enable row level security;

-- Solo se puede escribir la semana en curso (lunes de hoy en Monterrey).
create or replace function public.checkin_before_write() returns trigger
language plpgsql set search_path = public as $$
declare w date := date_trunc('week', now() at time zone 'America/Monterrey')::date;
begin
  if new.week <> w then raise exception 'Solo puedes contestar la semana actual' using errcode = '23514'; end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.checkin_before_write() from public, anon, authenticated;
drop trigger if exists checkin_guard on public.checkins;
create trigger checkin_guard before insert or update on public.checkins
  for each row execute function public.checkin_before_write();

create or replace function public.manual_touch() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
revoke execute on function public.manual_touch() from public, anon, authenticated;
drop trigger if exists manual_touch on public.manuals;
create trigger manual_touch before insert or update on public.manuals
  for each row execute function public.manual_touch();

-- ¿Ya contesté el check-in de esa semana?
create or replace function public.i_checked_in(w date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.checkins where user_id = auth.uid() and week = w)
$$;
revoke execute on function public.i_checked_in(date) from public, anon;
grant execute on function public.i_checked_in(date) to authenticated;

drop policy if exists manuals_read on public.manuals;
drop policy if exists manuals_add on public.manuals;
drop policy if exists manuals_edit on public.manuals;
create policy manuals_read on public.manuals for select to authenticated using (couple_id = public.my_couple());
create policy manuals_add on public.manuals for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy manuals_edit on public.manuals for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());

drop policy if exists checkins_read on public.checkins;
drop policy if exists checkins_add on public.checkins;
drop policy if exists checkins_edit on public.checkins;
create policy checkins_read on public.checkins for select to authenticated using (
  couple_id = public.my_couple() and (user_id = auth.uid() or public.i_checked_in(week)));
create policy checkins_add on public.checkins for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy checkins_edit on public.checkins for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());

drop trigger if exists cap_rows on public.manuals;
create trigger cap_rows before insert on public.manuals for each row execute function public.row_cap('10');
drop trigger if exists cap_rows on public.checkins;
create trigger cap_rows before insert on public.checkins for each row execute function public.row_cap('1000');

do $$
declare t text;
begin
  foreach t in array array['manuals', 'checkins'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Frasco de gratitud: una línea al día sobre la pareja ----------
create table if not exists public.thanks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  day date not null default (now() at time zone 'America/Monterrey')::date,
  text text not null check (char_length(text) between 1 and 140),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.thanks enable row level security;
create or replace function public.thanks_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.day := (now() at time zone 'America/Monterrey')::date; else new.day := old.day; end if;
  return new;
end $$;
revoke execute on function public.thanks_guard() from public, anon, authenticated;
drop trigger if exists thanks_guard on public.thanks;
create trigger thanks_guard before insert or update on public.thanks for each row execute function public.thanks_guard();
drop policy if exists thanks_read on public.thanks;
drop policy if exists thanks_add on public.thanks;
drop policy if exists thanks_edit on public.thanks;
drop policy if exists thanks_del on public.thanks;
create policy thanks_read on public.thanks for select to authenticated using (couple_id = public.my_couple());
create policy thanks_add on public.thanks for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy thanks_edit on public.thanks for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy thanks_del on public.thanks for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.thanks;
create trigger cap_rows before insert on public.thanks for each row execute function public.row_cap('4000');

-- Publicación en tiempo real de todas las tablas de este archivo.
do $$
declare t text;
begin
  foreach t in array array['thanks'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Semáforo de energía (junto al ánimo) ----------
alter table public.moods add column if not exists energy text;
alter table public.moods drop constraint if exists moods_energy_check;
alter table public.moods add constraint moods_energy_check check (energy is null or energy in ('alta', 'media', 'baja'));

-- ---------- Dos relojes: zona horaria de cada quien ----------
alter table public.members add column if not exists tz text;
alter table public.members drop constraint if exists members_tz_check;
alter table public.members add constraint members_tz_check check (tz is null or char_length(tz) <= 64);

-- ---------- Cuando nos veamos ('visita') y Reto semanal ('reto'): nuevos tipos en plans ----------
alter table public.plans drop constraint if exists plans_kind_check;
alter table public.plans add constraint plans_kind_check check (kind in ('plan', 'cita', 'compra', 'visita', 'reto'));
