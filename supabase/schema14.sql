-- schema14: función "Intimidad" (relaciones y pastilla del día siguiente, AE).
-- Se corre en el SQL Editor DESPUÉS de schema13.sql. Es idempotente: se puede correr otra vez sin problema.
-- Si se vuelve a correr cualquier schema anterior, después se corren otra vez 11, 12, 13 y 14.
-- Es dato de salud íntimo: nada de esto va a notificaciones, respaldo ni "en vivo" de cosas sensibles
-- (solo se avisa por cycle_settings, como el ciclo, y solo si quien anotó comparte su ciclo).

-- ---------- 1. Relaciones (quién anotó, qué día, con qué protección) ----------
-- Las dos personas de la pareja ven y pueden borrar las relaciones de la pareja.
create table if not exists public.intimacy (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade, -- quién lo anotó
  day date not null, -- el rango (2000 a mañana, hora de Monterrey) lo revisa intimacy_guard
  protection text not null default 'nose' check (protection in ('condon', 'hormonal', 'diu', 'interrumpido', 'ninguna', 'otro', 'nose')),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now() -- la hora la pone el servidor
);
create index if not exists intimacy_couple_day on public.intimacy (couple_id, day);

alter table public.intimacy enable row level security;
drop policy if exists intimacy_read on public.intimacy;
create policy intimacy_read on public.intimacy for select to authenticated
  using (couple_id = public.my_couple());
drop policy if exists intimacy_add on public.intimacy;
create policy intimacy_add on public.intimacy for insert to authenticated
  with check (user_id = auth.uid() and couple_id = public.my_couple());
drop policy if exists intimacy_edit on public.intimacy;
create policy intimacy_edit on public.intimacy for update to authenticated
  using (couple_id = public.my_couple()) with check (couple_id = public.my_couple());
drop policy if exists intimacy_del on public.intimacy;
create policy intimacy_del on public.intimacy for delete to authenticated
  using (couple_id = public.my_couple());

-- Fecha entre 2000-01-01 y mañana (hora de Monterrey). Va en trigger porque depende de "hoy".
-- Quien anotó y la pareja no se pueden cambiar; created_at lo pone el servidor.
create or replace function public.intimacy_guard() returns trigger
language plpgsql set search_path = public as $$
declare hoy date := (now() at time zone 'America/Monterrey')::date;
begin
  if tg_op = 'UPDATE' then
    new.couple_id := old.couple_id; new.user_id := old.user_id; new.created_at := old.created_at;
  else
    new.created_at := now();
  end if;
  if new.day < date '2000-01-01' or new.day > hoy + 1 then
    raise exception 'Esa fecha no es válida';
  end if;
  return new;
end $$;
revoke execute on function public.intimacy_guard() from public, anon, authenticated;
drop trigger if exists intimacy_guard on public.intimacy;
create trigger intimacy_guard before insert or update on public.intimacy
  for each row execute function public.intimacy_guard();

-- Tope de filas por pareja (mismo patrón que el resto de las tablas).
drop trigger if exists cap_rows on public.intimacy;
create trigger cap_rows before insert on public.intimacy
  for each row execute function public.row_cap('5000');

-- Relaciones: en vivo. Altas y cambios solo le llegan a la pareja (RLS); al borrar, Supabase avisa sin revisar
-- permisos, pero la llave es solo el número de fila (ni pareja ni día).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'intimacy') then
    alter publication supabase_realtime add table public.intimacy;
  end if;
end $$;

-- ---------- 2. Pastilla del día siguiente (AE) ----------
-- taken_by: quién la tomó (puede ser la pareja de quien la anota). Solo se ve si quien la tomó
-- comparte su ciclo, o a quien la anotó. taken_by no se puede cambiar después (para corregirlo: borrar y anotar otra vez).
create table if not exists public.ec_doses (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  -- quién lo anotó; si borra su cuenta, la anotación se queda (es de quien la tomó)
  user_id uuid default auth.uid() references auth.users on delete set null,
  taken_by uuid not null default auth.uid() references auth.users on delete cascade, -- quién la tomó (de la misma pareja)
  taken_at timestamptz not null, -- el rango (2000 a ahora+1 día) lo revisa ec_doses_guard
  kind text not null default 'nose' check (kind in ('levonorgestrel', 'ulipristal', 'otra', 'nose')),
  intimacy_id bigint references public.intimacy on delete set null, -- la relación que cubrió (misma pareja)
  vomited boolean not null default false, -- vomitó en las 3 h siguientes
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists ec_doses_couple_taken on public.ec_doses (couple_id, taken_at);
create index if not exists ec_doses_intimacy on public.ec_doses (intimacy_id);

alter table public.ec_doses enable row level security;
drop policy if exists ec_doses_read on public.ec_doses;
create policy ec_doses_read on public.ec_doses for select to authenticated
  using (taken_by = auth.uid()
    or (couple_id = public.my_couple() and (user_id = auth.uid() or public.cycle_shared(taken_by))));
drop policy if exists ec_doses_add on public.ec_doses;
create policy ec_doses_add on public.ec_doses for insert to authenticated
  with check (user_id = auth.uid() and couple_id = public.my_couple());
drop policy if exists ec_doses_edit on public.ec_doses;
create policy ec_doses_edit on public.ec_doses for update to authenticated
  using (taken_by = auth.uid() or (user_id = auth.uid() and couple_id = public.my_couple()))
  with check (taken_by = auth.uid() or (user_id = auth.uid() and couple_id = public.my_couple()));
drop policy if exists ec_doses_del on public.ec_doses;
create policy ec_doses_del on public.ec_doses for delete to authenticated
  using (taken_by = auth.uid() or (user_id = auth.uid() and couple_id = public.my_couple()));

-- Validaciones: fecha de la toma (2000 a ahora+1 día), quien la tomó y la relación ligada deben ser de la misma pareja.
-- Va como security definer para poder leer members e intimacy sin que RLS esconda la fila.
-- Al cambiar una fila solo se revisa lo que cambió: si no, borrar una relación (deja intimacy_id en null) o borrar una
-- cuenta fallaría cuando quien la tomó ya no está en la pareja.
create or replace function public.ec_doses_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    -- user_id solo puede quedar vacío (lo hace Postgres al borrar la cuenta de quien anotó).
    new.couple_id := old.couple_id; new.taken_by := old.taken_by; new.created_at := old.created_at;
    new.user_id := case when new.user_id is null then null else old.user_id end;
    -- Si quien la tomó corrige algo que anotó la otra persona, la anotación pasa a ser suya: así lo que escriba
    -- solo lo ve la pareja si comparte su ciclo.
    if auth.uid() = old.taken_by
       and (new.taken_at, new.kind, new.vomited, new.note) is distinct from (old.taken_at, old.kind, old.vomited, old.note) then
      new.user_id := auth.uid();
    end if;
  else
    -- Pareja ajena: no se revisa nada más (para no revelar quién o qué existe allá); la rechaza RLS.
    if auth.uid() is not null and new.couple_id is distinct from public.my_couple() then
      return new;
    end if;
    new.created_at := now();
    if not exists (select 1 from public.members m where m.user_id = new.taken_by and m.couple_id = new.couple_id) then
      raise exception 'Quien la tomó tiene que ser de la pareja';
    end if;
  end if;
  if (tg_op = 'INSERT' or new.taken_at is distinct from old.taken_at)
     and (new.taken_at < timestamptz '2000-01-01 00:00+00' or new.taken_at > now() + interval '1 day') then
    raise exception 'Esa fecha y hora no son válidas';
  end if;
  if new.intimacy_id is not null and (tg_op = 'INSERT' or new.intimacy_id is distinct from old.intimacy_id) and not exists (
    select 1 from public.intimacy i where i.id = new.intimacy_id and i.couple_id = new.couple_id) then
    raise exception 'Esa relación no es de su pareja';
  end if;
  return new;
end $$;
revoke execute on function public.ec_doses_guard() from public, anon, authenticated;
drop trigger if exists ec_doses_guard on public.ec_doses;
create trigger ec_doses_guard before insert or update on public.ec_doses
  for each row execute function public.ec_doses_guard();

-- Tope de filas por pareja.
drop trigger if exists cap_rows on public.ec_doses;
create trigger cap_rows before insert on public.ec_doses
  for each row execute function public.row_cap('1000');

-- La pareja se entera en vivo "tocando" cycle_settings de quien tomó la pastilla (como cycle_log_bump).
-- No se manda nada de la pastilla por realtime: ec_doses NO va en supabase_realtime (al borrar, la llave
-- diría qué día y quién). Solo sirve si quien la tomó comparte su ciclo.
create or replace function public.ec_doses_bump() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.cycle_settings set updated_at = now()
  where user_id = coalesce(new.taken_by, old.taken_by) and share;
  return null;
end $$;
revoke execute on function public.ec_doses_bump() from public, anon, authenticated;
drop trigger if exists ec_doses_bump on public.ec_doses;
create trigger ec_doses_bump after insert or update or delete on public.ec_doses
  for each row execute function public.ec_doses_bump();
