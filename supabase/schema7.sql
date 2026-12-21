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
