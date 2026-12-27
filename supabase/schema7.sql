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
