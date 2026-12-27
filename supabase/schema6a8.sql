-- Nosotros: correr TODO esto una sola vez en el SQL Editor de Supabase (schema6 + schema7). Es idempotente: se puede repetir sin problema.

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

-- ===== schema7 =====

-- schema7: Vales canjeables. Se corre en el SQL Editor después de schema6.sql. Es idempotente.

create table if not exists public.vouchers (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade, -- quien lo regala
  to_user uuid not null references auth.users on delete cascade,
  text text not null check (char_length(text) between 1 and 100),
  status text not null default 'disponible' check (status in ('disponible', 'canjeado', 'cumplido')),
  redeemed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists vouchers_couple on public.vouchers (couple_id);
alter table public.vouchers enable row level security;

-- Solo cambia el estado: quien lo recibe lo canjea (disponible -> canjeado) y quien lo regaló lo cumple (canjeado -> cumplido).
create or replace function public.vouchers_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.text is distinct from old.text or new.user_id is distinct from old.user_id
     or new.to_user is distinct from old.to_user or new.couple_id is distinct from old.couple_id then
    raise exception 'Solo se puede cambiar el estado del vale';
  end if;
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
drop trigger if exists vouchers_guard on public.vouchers;
create trigger vouchers_guard before update on public.vouchers for each row execute function public.vouchers_guard();

drop policy if exists vouchers_read on public.vouchers;
drop policy if exists vouchers_add on public.vouchers;
drop policy if exists vouchers_edit on public.vouchers;
drop policy if exists vouchers_del on public.vouchers;
create policy vouchers_read on public.vouchers for select to authenticated using (couple_id = public.my_couple());
create policy vouchers_add on public.vouchers for insert to authenticated with check (
  user_id = auth.uid() and couple_id = public.my_couple() and status = 'disponible'
  and exists (select 1 from public.members m where m.user_id = to_user and m.couple_id = public.my_couple() and m.user_id <> auth.uid()));
create policy vouchers_edit on public.vouchers for update to authenticated
  using (couple_id = public.my_couple() and (user_id = auth.uid() or to_user = auth.uid()))
  with check (couple_id = public.my_couple());
create policy vouchers_del on public.vouchers for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.vouchers;
create trigger cap_rows before insert on public.vouchers for each row execute function public.row_cap('500');

do $$
declare t text;
begin
  foreach t in array array['vouchers'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Bitácora de paseos ----------
create table if not exists public.walks (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null default (now() at time zone 'America/Monterrey')::date,
  place text not null check (char_length(place) between 1 and 80),
  note text check (char_length(note) <= 200),
  stars smallint check (stars between 1 and 5),
  created_at timestamptz not null default now()
);
create index if not exists walks_couple_day on public.walks (couple_id, day desc);
alter table public.walks enable row level security;
drop policy if exists walks_read on public.walks;
drop policy if exists walks_add on public.walks;
drop policy if exists walks_edit on public.walks;
drop policy if exists walks_del on public.walks;
create policy walks_read on public.walks for select to authenticated using (couple_id = public.my_couple());
create policy walks_add on public.walks for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy walks_edit on public.walks for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy walks_del on public.walks for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.walks;
create trigger cap_rows before insert on public.walks for each row execute function public.row_cap('3000');
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'walks') then
    alter publication supabase_realtime add table public.walks;
  end if;
end $$;

-- ---------- Caja de consuelo: cosas que animan a cada quien en un mal día (la pareja las ve para saber cómo ayudar) ----------
create table if not exists public.comfort_items (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  text text not null check (char_length(text) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists comfort_items_couple on public.comfort_items (couple_id);
alter table public.comfort_items enable row level security;
drop policy if exists comfort_read on public.comfort_items;
drop policy if exists comfort_add on public.comfort_items;
drop policy if exists comfort_del on public.comfort_items;
create policy comfort_read on public.comfort_items for select to authenticated using (couple_id = public.my_couple());
create policy comfort_add on public.comfort_items for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy comfort_del on public.comfort_items for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.comfort_items;
create trigger cap_rows before insert on public.comfort_items for each row execute function public.row_cap('300');
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'comfort_items') then
    alter publication supabase_realtime add table public.comfort_items;
  end if;
end $$;


-- ---------- Recetas juntos: cualquiera agrega; quien la creó la borra; cualquiera registra cuándo la cocinaron ----------
create table if not exists public.recipes (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  notes text check (char_length(notes) <= 600), -- ingredientes y pasos, en texto libre
  created_at timestamptz not null default now()
);
create index if not exists recipes_couple on public.recipes (couple_id);
alter table public.recipes enable row level security;
drop policy if exists recipes_read on public.recipes;
drop policy if exists recipes_add on public.recipes;
drop policy if exists recipes_del on public.recipes;
create policy recipes_read on public.recipes for select to authenticated using (couple_id = public.my_couple());
create policy recipes_add on public.recipes for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy recipes_del on public.recipes for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.recipes;
create trigger cap_rows before insert on public.recipes for each row execute function public.row_cap('300');
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'recipes') then
    alter publication supabase_realtime add table public.recipes;
  end if;
end $$;

create table if not exists public.recipe_cooks (
  id bigint generated always as identity primary key,
  recipe_id bigint not null references public.recipes on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade, -- quien registró la cocina
  day date not null default (now() at time zone 'America/Monterrey')::date,
  note text check (char_length(note) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists recipe_cooks_recipe on public.recipe_cooks (recipe_id, day desc);
create index if not exists recipe_cooks_couple on public.recipe_cooks (couple_id);
alter table public.recipe_cooks enable row level security;
drop policy if exists recipe_cooks_read on public.recipe_cooks;
drop policy if exists recipe_cooks_add on public.recipe_cooks;
drop policy if exists recipe_cooks_del on public.recipe_cooks;
create policy recipe_cooks_read on public.recipe_cooks for select to authenticated using (couple_id = public.my_couple());
create policy recipe_cooks_add on public.recipe_cooks for insert to authenticated with check (
  user_id = auth.uid() and couple_id = public.my_couple()
  and exists (select 1 from public.recipes r where r.id = recipe_id and r.couple_id = public.my_couple()));
create policy recipe_cooks_del on public.recipe_cooks for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.recipe_cooks;
create trigger cap_rows before insert on public.recipe_cooks for each row execute function public.row_cap('3000');
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'recipe_cooks') then
    alter publication supabase_realtime add table public.recipe_cooks;
  end if;
end $$;

-- ---------- Canción de la semana: cada quien elige una canción por semana; la pareja la ve ----------
create table if not exists public.songs (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week date not null check (extract(isodow from week) = 1),
  title text not null check (char_length(title) between 1 and 80),
  artist text check (char_length(artist) <= 60),
  url text check (char_length(url) <= 300 and url like 'https://%'),
  note text check (char_length(note) <= 140),
  created_at timestamptz not null default now(),
  unique (user_id, week)
);
create index if not exists songs_couple_week on public.songs (couple_id, week desc);
alter table public.songs enable row level security;

-- La semana siempre es la de hoy (lunes en Monterrey) al crear; al editar no cambia de semana ni de dueña.
create or replace function public.songs_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.week := date_trunc('week', now() at time zone 'America/Monterrey')::date;
  else
    new.week := old.week; new.user_id := old.user_id; new.couple_id := old.couple_id;
  end if;
  return new;
end $$;
revoke execute on function public.songs_guard() from public, anon, authenticated;
drop trigger if exists songs_guard on public.songs;
create trigger songs_guard before insert or update on public.songs for each row execute function public.songs_guard();

drop policy if exists songs_read on public.songs;
drop policy if exists songs_add on public.songs;
drop policy if exists songs_edit on public.songs;
drop policy if exists songs_del on public.songs;
create policy songs_read on public.songs for select to authenticated using (couple_id = public.my_couple());
create policy songs_add on public.songs for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy songs_edit on public.songs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy songs_del on public.songs for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.songs;
create trigger cap_rows before insert on public.songs for each row execute function public.row_cap('1000');
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'songs') then
    alter publication supabase_realtime add table public.songs;
  end if;
end $$;

-- ---------- Lugares por probar ----------
create table if not exists public.todo_places (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade, -- quien lo agregó
  name text not null check (char_length(name) between 1 and 80),
  kind text not null default 'otro' check (kind in ('comer', 'cafe', 'paseo', 'otro')),
  note text check (char_length(note) <= 200),
  done_on date, -- fecha en que fueron; null = pendiente
  created_at timestamptz not null default now()
);
create index if not exists todo_places_couple on public.todo_places (couple_id, done_on);
alter table public.todo_places enable row level security;

-- Solo cambia done_on (marcar o desmarcar visitado): nombre, tipo, nota y autor no se tocan.
create or replace function public.todo_places_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.name is distinct from old.name or new.kind is distinct from old.kind or new.note is distinct from old.note
     or new.user_id is distinct from old.user_id or new.couple_id is distinct from old.couple_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Solo se puede marcar como visitado';
  end if;
  if new.done_on is not null and new.done_on > (now() at time zone 'America/Monterrey')::date + 1 then
    raise exception 'La fecha de visita no puede ser futura';
  end if;
  return new;
end $$;
revoke execute on function public.todo_places_guard() from public, anon, authenticated;
drop trigger if exists todo_places_guard on public.todo_places;
create trigger todo_places_guard before update on public.todo_places for each row execute function public.todo_places_guard();

drop policy if exists todo_places_read on public.todo_places;
drop policy if exists todo_places_add on public.todo_places;
drop policy if exists todo_places_edit on public.todo_places;
drop policy if exists todo_places_del on public.todo_places;
create policy todo_places_read on public.todo_places for select to authenticated using (couple_id = public.my_couple());
create policy todo_places_add on public.todo_places for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple() and done_on is null);
create policy todo_places_edit on public.todo_places for update to authenticated using (couple_id = public.my_couple()) with check (couple_id = public.my_couple());
create policy todo_places_del on public.todo_places for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.todo_places;
create trigger cap_rows before insert on public.todo_places for each row execute function public.row_cap('500');
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'todo_places') then
    alter publication supabase_realtime add table public.todo_places;
  end if;
end $$;

-- ---------- Rutina compartida: pasos diarios de cada quien (máx. 5 por parte del día) ----------
create table if not exists public.routine_items (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade, -- quien lo creó
  label text not null check (char_length(label) between 1 and 60),
  slot text not null check (slot in ('manana', 'noche')),
  created_at timestamptz not null default now()
);
create index if not exists routine_items_couple on public.routine_items (couple_id, slot);
alter table public.routine_items enable row level security;
drop policy if exists routine_items_read on public.routine_items;
drop policy if exists routine_items_add on public.routine_items;
drop policy if exists routine_items_del on public.routine_items;
create policy routine_items_read on public.routine_items for select to authenticated using (couple_id = public.my_couple());
create policy routine_items_add on public.routine_items for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy routine_items_del on public.routine_items for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.routine_items;
create trigger cap_rows before insert on public.routine_items for each row execute function public.row_cap('20');

-- Tope de 5 pasos por parte del día y pareja (además del tope total de 20).
create or replace function public.routine_slot_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.routine_items where couple_id = new.couple_id and slot = new.slot;
  if n >= 5 then raise exception 'Ya hay 5 pasos en esa parte del día'; end if;
  return new;
end $$;
revoke execute on function public.routine_slot_guard() from public, anon, authenticated;
drop trigger if exists routine_slot_guard on public.routine_items;
create trigger routine_slot_guard before insert on public.routine_items for each row execute function public.routine_slot_guard();

-- Marcas: cada quien marca los suyos del día. El día lo fija el servidor (hoy en Monterrey) y no se puede editar.
create table if not exists public.routine_checks (
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  item_id bigint not null references public.routine_items on delete cascade,
  day date not null default (now() at time zone 'America/Monterrey')::date,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id, day)
);
create index if not exists routine_checks_couple_day on public.routine_checks (couple_id, day);
alter table public.routine_checks enable row level security;
create or replace function public.routine_checks_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.day := (now() at time zone 'America/Monterrey')::date; else new.day := old.day; end if;
  return new;
end $$;
revoke execute on function public.routine_checks_guard() from public, anon, authenticated;
drop trigger if exists routine_checks_guard on public.routine_checks;
create trigger routine_checks_guard before insert or update on public.routine_checks for each row execute function public.routine_checks_guard();
drop policy if exists routine_checks_read on public.routine_checks;
drop policy if exists routine_checks_add on public.routine_checks;
drop policy if exists routine_checks_del on public.routine_checks;
create policy routine_checks_read on public.routine_checks for select to authenticated using (couple_id = public.my_couple());
create policy routine_checks_add on public.routine_checks for insert to authenticated with check (
  user_id = auth.uid() and couple_id = public.my_couple()
  and exists (select 1 from public.routine_items i where i.id = item_id and i.couple_id = public.my_couple()));
-- Solo se puede quitar la marca de hoy: lo de días anteriores queda como historial (la racha depende de eso).
create policy routine_checks_del on public.routine_checks for delete to authenticated using (
  user_id = auth.uid() and day = (now() at time zone 'America/Monterrey')::date);
drop trigger if exists cap_rows on public.routine_checks;
create trigger cap_rows before insert on public.routine_checks for each row execute function public.row_cap('20000');

do $$
declare t text;
begin
  foreach t in array array['routine_items', 'routine_checks'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Tradiciones anuales: rituales que se repiten cada año (primer café, playa, aniversario) ----------
create table if not exists public.traditions (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  month smallint not null check (month between 1 and 12),
  day smallint not null check (day between 1 and 31),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  -- Ningún mes tiene más días de los que le tocan (29 de febrero sí se acepta).
  constraint traditions_day_mes check (day <= case month when 2 then 29 when 4 then 30 when 6 then 30 when 9 then 30 when 11 then 30 else 31 end)
);
create index if not exists traditions_couple on public.traditions (couple_id);
alter table public.traditions enable row level security;
drop policy if exists traditions_read on public.traditions;
drop policy if exists traditions_add on public.traditions;
drop policy if exists traditions_del on public.traditions;
create policy traditions_read on public.traditions for select to authenticated using (couple_id = public.my_couple());
create policy traditions_add on public.traditions for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy traditions_del on public.traditions for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.traditions;
create trigger cap_rows before insert on public.traditions for each row execute function public.row_cap('100');
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'traditions') then
    alter publication supabase_realtime add table public.traditions;
  end if;
end $$;

-- Veces que la pareja la hizo: una marca por año. Borrar el traditions borra sus marcas.
create table if not exists public.tradition_done (
  id bigint generated always as identity primary key,
  tradition_id bigint not null references public.traditions on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year smallint not null check (year between 2000 and 2999),
  created_at timestamptz not null default now(),
  unique (tradition_id, year)
);
create index if not exists tradition_done_couple on public.tradition_done (couple_id);
alter table public.tradition_done enable row level security;
drop policy if exists tradition_done_read on public.tradition_done;
drop policy if exists tradition_done_add on public.tradition_done;
drop policy if exists tradition_done_del on public.tradition_done;
create policy tradition_done_read on public.tradition_done for select to authenticated using (couple_id = public.my_couple());
create policy tradition_done_add on public.tradition_done for insert to authenticated with check (
  user_id = auth.uid() and couple_id = public.my_couple()
  and exists (select 1 from public.traditions t where t.id = tradition_id and t.couple_id = public.my_couple()));
create policy tradition_done_del on public.tradition_done for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.tradition_done;
create trigger cap_rows before insert on public.tradition_done for each row execute function public.row_cap('2000');
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tradition_done') then
    alter publication supabase_realtime add table public.tradition_done;
  end if;
end $$;

-- ===== schema8 =====

-- schema8: permisos de Storage por dueño, my_couple cerrada a anónimos, y avisos de tradiciones, vales y rutina.
-- Se corre en el SQL Editor DESPUÉS de schema7.sql (o de schema6y7.sql / schema6a8.sql). Es idempotente.

-- ---------- A5: en Storage, solo quien subió el archivo lo puede borrar ----------
-- Antes cualquiera de la pareja podía borrar fotos y audios ajenos. Ahora el dueño del objeto (owner_id) debe ser quien borra.
-- Si el proyecto no tiene la columna owner_id, no se toca nada (y se avisa en el log).
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'objects' and column_name = 'owner_id') then
    drop policy if exists nosotros_fotos_del on storage.objects;
    create policy nosotros_fotos_del on storage.objects for delete to authenticated
      using (bucket_id = 'fotos' and owner_id = auth.uid()::text and (storage.foldername(name))[1] = public.my_couple()::text);

    drop policy if exists nosotros_voz_del on storage.objects;
    create policy nosotros_voz_del on storage.objects for delete to authenticated
      using (bucket_id = 'voz' and owner_id = auth.uid()::text and (storage.foldername(name))[1] = public.my_couple()::text);
  else
    raise notice 'storage.objects no tiene owner_id: las políticas de borrado de fotos y voz no cambiaron';
  end if;
end $$;

-- ---------- A7: my_couple() solo la pueden ejecutar usuarias con sesión ----------
-- Las políticas RLS corren como authenticated, así que hay que dejarle el permiso explícitamente.
revoke execute on function public.my_couple() from public, anon;
grant execute on function public.my_couple() to authenticated;

-- ---------- Preferencias de avisos (cada quien las suyas) ----------
-- Hoy solo existe el aviso de vales. Es opcional: empieza apagado.
create table if not exists public.reminder_prefs (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  vouchers_weekly boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.reminder_prefs enable row level security;
drop policy if exists reminder_prefs_read on public.reminder_prefs;
drop policy if exists reminder_prefs_add on public.reminder_prefs;
drop policy if exists reminder_prefs_edit on public.reminder_prefs;
drop policy if exists reminder_prefs_del on public.reminder_prefs;
-- Cada quien ve y cambia solo su propia preferencia.
create policy reminder_prefs_read on public.reminder_prefs for select to authenticated using (user_id = auth.uid());
create policy reminder_prefs_add on public.reminder_prefs for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy reminder_prefs_edit on public.reminder_prefs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy reminder_prefs_del on public.reminder_prefs for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.reminder_prefs;
create trigger cap_rows before insert on public.reminder_prefs for each row execute function public.row_cap('10');

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reminder_prefs') then
    alter publication supabase_realtime add table public.reminder_prefs;
  end if;
end $$;

-- ---------- C3: aviso de tradiciones (un día antes y el mismo día) ----------
-- La fecha de cada año sale de month/day. El 29 de febrero cae el 28 en años no bisiestos.
-- p_today existe para probar fechas concretas; en producción va null y usa la fecha de hoy en Monterrey.
create or replace function public.tradition_reminders(p_today date default null)
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = public as $$
declare
  today date := coalesce(p_today, (now() at time zone 'America/Monterrey')::date);
begin
  return query
  with cand as (
    select t.couple_id, null::uuid as target,
      'trad' || t.id || '-' || g.y as k,
      t.title as what,
      make_date(g.y, t.month, least(t.day, extract(day from (make_date(g.y, t.month, 1) + interval '1 month - 1 day'))::int)) as d
    from public.traditions t
    cross join generate_series(extract(year from today)::int, extract(year from today)::int + 1) as g(y)
  ), due as (
    select cand.*, case when cand.d = today then 'hoy' else 'manana' end as cuando
    from cand where cand.d in (today, today + 1)
  ), fresh as (
    insert into public.reminders_sent (couple_id, key, day)
    select due.couple_id, due.k, today from due
    on conflict do nothing
    returning reminders_sent.couple_id, reminders_sent.key
  )
  select s.endpoint, s.p256dh, s.auth,
    'Nosotros'::text,
    case when due.cuando = 'hoy' then 'Hoy: ' || due.what || ' 🎉' else 'Mañana: ' || due.what || ' 🎉' end,
    'rec-' || due.k
  from fresh
  join due on due.couple_id = fresh.couple_id and due.k = fresh.key
  join public.push_subs s on s.couple_id = due.couple_id;
end $$;
revoke execute on function public.tradition_reminders(date) from public, anon, authenticated;

-- ---------- C4: vales sin canjear (aviso semanal, solo a quien lo activó) ----------
-- Se manda los viernes, una vez por semana por receptor. El texto no revela el vale.
create or replace function public.voucher_reminders(p_today date default null)
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = public as $$
declare
  today date := coalesce(p_today, (now() at time zone 'America/Monterrey')::date);
  monday date := today - (extract(isodow from today)::int - 1);
begin
  if extract(isodow from today)::int <> 5 then
    return;
  end if;
  return query
  with cand as (
    select p.couple_id, p.user_id as target,
      'vale-' || p.user_id || '-' || monday as k
    from public.reminder_prefs p
    where p.vouchers_weekly
      and exists (select 1 from public.vouchers v
                  where v.to_user = p.user_id and v.couple_id = p.couple_id and v.status = 'disponible')
  ), deliverable as (
    select cand.* from cand
    where exists (select 1 from public.push_subs ps where ps.user_id = cand.target)
  ), fresh as (
    insert into public.reminders_sent (couple_id, key, day)
    select d.couple_id, d.k, today from deliverable d
    on conflict do nothing
    returning reminders_sent.couple_id, reminders_sent.key
  )
  select s.endpoint, s.p256dh, s.auth,
    'Nosotros'::text,
    'Tienes algo pendiente por canjear 🎁'::text,
    'rec-' || d.k
  from fresh
  join deliverable d on d.couple_id = fresh.couple_id and d.k = fresh.key
  join public.push_subs s on s.user_id = d.target;
end $$;
revoke execute on function public.voucher_reminders(date) from public, anon, authenticated;

-- ---------- C5: rutina de las 9 am a quien tenga pasos sin marcar hoy ----------
-- Solo si la pareja tiene pasos. Cada quien marca los suyos, así que se revisa por persona.
create or replace function public.routine_reminders(p_today date default null)
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = public as $$
declare
  today date := coalesce(p_today, (now() at time zone 'America/Monterrey')::date);
begin
  return query
  with pend as (
    select m.user_id, m.couple_id,
      (select count(*) from public.routine_items i
        where i.couple_id = m.couple_id
          and not exists (select 1 from public.routine_checks c
                          where c.item_id = i.id and c.user_id = m.user_id and c.day = today)) as sin_marcar
    from public.members m
  ), cand as (
    select p.couple_id, p.user_id as target, 'rut-' || p.user_id as k
    from pend p
    where p.sin_marcar > 0
  ), deliverable as (
    select cand.* from cand
    where exists (select 1 from public.push_subs ps where ps.user_id = cand.target)
  ), fresh as (
    insert into public.reminders_sent (couple_id, key, day)
    select d.couple_id, d.k, today from deliverable d
    on conflict do nothing
    returning reminders_sent.couple_id, reminders_sent.key
  )
  select s.endpoint, s.p256dh, s.auth,
    'Nosotros'::text,
    'Tu rutina de hoy te espera ✨'::text,
    'rec-' || d.k
  from fresh
  join deliverable d on d.couple_id = fresh.couple_id and d.k = fresh.key
  join public.push_subs s on s.user_id = d.target;
end $$;
revoke execute on function public.routine_reminders(date) from public, anon, authenticated;

-- ---------- Recordatorio diario: junta todo lo que ya existía con lo nuevo ----------
-- due_reminders_base (fechas) y cycle_reminders (ciclo) vienen de schema2 y schema5. Aquí solo se agregan las tres nuevas.
create or replace function public.due_reminders()
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language sql security definer set search_path = public as $$
  select * from public.due_reminders_base()
  union all
  select * from public.cycle_reminders()
  union all
  select * from public.tradition_reminders()
  union all
  select * from public.voucher_reminders()
  union all
  select * from public.routine_reminders()
$$;
revoke execute on function public.due_reminders() from public, anon, authenticated;
grant execute on function public.due_reminders() to service_role;
