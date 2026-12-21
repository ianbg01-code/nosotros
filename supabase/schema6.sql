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
create trigger cap_rows before insert on public.thanks for each row execute function public.row_cap('20000');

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
-- Un solo reto por semana y pareja (el título es el lunes de la semana).
create unique index if not exists plans_reto_week on public.plans (couple_id, title) where kind = 'reto';

-- ---------- Esto o aquello: la elección de tu pareja se ve cuando tú ya elegiste ----------
create table if not exists public.choices (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  idx smallint not null check (idx between 0 and 199),
  pick smallint not null check (pick in (0, 1)),
  created_at timestamptz not null default now(),
  primary key (user_id, idx)
);
alter table public.choices enable row level security;
create or replace function public.i_chose(i smallint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.choices where user_id = auth.uid() and idx = i)
$$;
revoke execute on function public.i_chose(smallint) from public, anon;
grant execute on function public.i_chose(smallint) to authenticated;
drop policy if exists choices_read on public.choices;
drop policy if exists choices_add on public.choices;
create policy choices_read on public.choices for select to authenticated using (
  couple_id = public.my_couple() and (user_id = auth.uid() or public.i_chose(idx)));
create policy choices_add on public.choices for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
drop trigger if exists cap_rows on public.choices;
create trigger cap_rows before insert on public.choices for each row execute function public.row_cap('400');

-- ---------- ¿Cuánto me conoces? La respuesta correcta solo se lee después de adivinar ----------
create table if not exists public.quiz_q (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  question text not null check (char_length(question) between 3 and 100),
  created_at timestamptz not null default now()
);
create table if not exists public.quiz_a (
  quiz_id bigint primary key references public.quiz_q on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  answer text not null check (char_length(answer) between 1 and 100)
);
create table if not exists public.quiz_guess (
  quiz_id bigint not null references public.quiz_q on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  guess text not null check (char_length(guess) between 1 and 100),
  ok boolean,
  created_at timestamptz not null default now(),
  primary key (quiz_id, user_id)
);
alter table public.quiz_q enable row level security;
alter table public.quiz_a enable row level security;
alter table public.quiz_guess enable row level security;
create or replace function public.i_guessed(q bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.quiz_guess where user_id = auth.uid() and quiz_id = q)
$$;
revoke execute on function public.i_guessed(bigint) from public, anon;
grant execute on function public.i_guessed(bigint) to authenticated;
-- Una vez enviada la respuesta de quien adivina, no se puede cambiar (solo marcar si acertó).
create or replace function public.quiz_guess_lock() returns trigger
language plpgsql set search_path = public as $$
begin new.quiz_id := old.quiz_id; new.guess := old.guess; new.user_id := old.user_id; return new; end $$;
revoke execute on function public.quiz_guess_lock() from public, anon, authenticated;
drop trigger if exists quiz_guess_lock on public.quiz_guess;
create trigger quiz_guess_lock before update on public.quiz_guess for each row execute function public.quiz_guess_lock();

drop policy if exists quiz_q_read on public.quiz_q;
drop policy if exists quiz_q_add on public.quiz_q;
drop policy if exists quiz_q_del on public.quiz_q;
create policy quiz_q_read on public.quiz_q for select to authenticated using (couple_id = public.my_couple());
create policy quiz_q_add on public.quiz_q for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy quiz_q_del on public.quiz_q for delete to authenticated using (user_id = auth.uid());

drop policy if exists quiz_a_read on public.quiz_a;
drop policy if exists quiz_a_add on public.quiz_a;
create policy quiz_a_read on public.quiz_a for select to authenticated using (
  couple_id = public.my_couple() and (user_id = auth.uid() or public.i_guessed(quiz_id)));
create policy quiz_a_add on public.quiz_a for insert to authenticated with check (
  user_id = auth.uid() and couple_id = public.my_couple()
  and exists (select 1 from public.quiz_q q where q.id = quiz_id and q.user_id = auth.uid()));

drop policy if exists quiz_guess_read on public.quiz_guess;
drop policy if exists quiz_guess_add on public.quiz_guess;
drop policy if exists quiz_guess_edit on public.quiz_guess;
create policy quiz_guess_read on public.quiz_guess for select to authenticated using (couple_id = public.my_couple());
create policy quiz_guess_add on public.quiz_guess for insert to authenticated with check (
  user_id = auth.uid() and couple_id = public.my_couple()
  and exists (select 1 from public.quiz_q q where q.id = quiz_id and q.couple_id = public.my_couple() and q.user_id <> auth.uid()));
create policy quiz_guess_edit on public.quiz_guess for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());

drop trigger if exists cap_rows on public.quiz_q;
create trigger cap_rows before insert on public.quiz_q for each row execute function public.row_cap('500');

do $$
declare t text;
begin
  foreach t in array array['choices', 'quiz_q', 'quiz_a', 'quiz_guess'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Meta de ahorro ----------
create table if not exists public.goals (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  target numeric(10, 2) not null check (target > 0 and target < 10000000),
  created_at timestamptz not null default now()
);
create table if not exists public.goal_adds (
  id bigint generated always as identity primary key,
  goal_id bigint not null references public.goals on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  amount numeric(10, 2) not null check (amount > 0 and amount < 1000000),
  created_at timestamptz not null default now()
);
create index if not exists goal_adds_goal on public.goal_adds (goal_id);
alter table public.goals enable row level security;
alter table public.goal_adds enable row level security;
drop policy if exists goals_read on public.goals;
drop policy if exists goals_add on public.goals;
drop policy if exists goals_del on public.goals;
create policy goals_read on public.goals for select to authenticated using (couple_id = public.my_couple());
create policy goals_add on public.goals for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy goals_del on public.goals for delete to authenticated using (user_id = auth.uid());
drop policy if exists goal_adds_read on public.goal_adds;
drop policy if exists goal_adds_add on public.goal_adds;
drop policy if exists goal_adds_del on public.goal_adds;
create policy goal_adds_read on public.goal_adds for select to authenticated using (couple_id = public.my_couple());
create policy goal_adds_add on public.goal_adds for insert to authenticated with check (
  user_id = auth.uid() and couple_id = public.my_couple()
  and exists (select 1 from public.goals g where g.id = goal_id and g.couple_id = public.my_couple()));
create policy goal_adds_del on public.goal_adds for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.goals;
create trigger cap_rows before insert on public.goals for each row execute function public.row_cap('50');
drop trigger if exists cap_rows on public.goal_adds;
create trigger cap_rows before insert on public.goal_adds for each row execute function public.row_cap('5000');
do $$
declare t text;
begin
  foreach t in array array['goals', 'goal_adds'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Mensajes de voz (hasta 30 s): bucket privado 'voz', una carpeta por pareja ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voz', 'voz', false, 1048576, array['audio/mp4', 'audio/webm', 'audio/ogg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.couple_voice_count() returns int
language sql stable security definer set search_path = public, storage as $$
  select count(*)::int from storage.objects
  where bucket_id = 'voz' and (storage.foldername(name))[1] = public.my_couple()::text
$$;
revoke execute on function public.couple_voice_count() from public, anon;
grant execute on function public.couple_voice_count() to authenticated;

drop policy if exists nosotros_voz_read on storage.objects;
drop policy if exists nosotros_voz_add on storage.objects;
drop policy if exists nosotros_voz_del on storage.objects;
create policy nosotros_voz_read on storage.objects for select to authenticated
  using (bucket_id = 'voz' and (storage.foldername(name))[1] = public.my_couple()::text);
create policy nosotros_voz_add on storage.objects for insert to authenticated
  with check (bucket_id = 'voz' and (storage.foldername(name))[1] = public.my_couple()::text and public.couple_voice_count() < 300);
create policy nosotros_voz_del on storage.objects for delete to authenticated
  using (bucket_id = 'voz' and (storage.foldername(name))[1] = public.my_couple()::text);

create table if not exists public.voices (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  path text not null check (char_length(path) <= 200),
  secs smallint not null check (secs between 1 and 31),
  created_at timestamptz not null default now()
);
alter table public.voices enable row level security;
drop policy if exists voices_read on public.voices;
drop policy if exists voices_add on public.voices;
drop policy if exists voices_del on public.voices;
create policy voices_read on public.voices for select to authenticated using (couple_id = public.my_couple());
create policy voices_add on public.voices for insert to authenticated with check (
  user_id = auth.uid() and couple_id = public.my_couple() and split_part(path, '/', 1) = public.my_couple()::text);
create policy voices_del on public.voices for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.voices;
create trigger cap_rows before insert on public.voices for each row execute function public.row_cap('300');
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'voices') then
    alter publication supabase_realtime add table public.voices;
  end if;
end $$;
