-- schema15: Anticoncepción activa (método, desde cuándo, hasta cuándo).
-- Se corre en el SQL Editor DESPUÉS de schema14.sql. Es idempotente: se puede correr otra vez sin problema.
-- Si se vuelve a correr cualquier schema anterior, después se corren otra vez 11, 12, 13, 14 y 15.
-- Es dato de salud: solo lo ve quien lo anotó, quien es "el cuerpo" del método (about) y, si ella lo decide
-- (visible), la pareja. La pareja puede anotar en el ciclo de ella solo si ella activó Compartir y
-- "Permitir que <pareja> anote" (partner_log, schema10). Fuera del "en vivo", sin avisos ni respaldo.

-- ---------- 1. Tabla ----------
create table if not exists public.contraception (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  about uuid not null references auth.users on delete cascade, -- de quién es el método (su cuerpo)
  added_by uuid default auth.uid() references auth.users on delete set null, -- quién lo anotó
  method text not null check (method in ('condon','combinada','parche','anillo','progestageno','inyeccion','implante','diu_hormonal','diu_cobre','vasectomia','ligadura','retiro','ninguno','otro')),
  since date, -- desde cuándo (2000 a mañana, hora de Monterrey)
  until date, -- null = activo; con fecha = ya lo dejó
  visible boolean not null default false, -- solo `about` puede cambiarlo: si la pareja lo ve
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists contraception_couple on public.contraception (couple_id, about);

alter table public.contraception enable row level security;
revoke all on public.contraception from anon;

-- ---------- 2. Guard: quién anotó, qué puede cambiar cada quien, fechas ----------
-- Reutiliza cycle_partner_can_log(owner) de schema10 (la pareja puede anotar: share + partner_log activos).
-- Congela couple_id, about, added_by y created_at. Si no es quien tiene el método (about), tampoco puede
-- cambiar method, since ni visible: solo until y note.
create or replace function public.contraception_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare hoy date := (now() at time zone 'America/Monterrey')::date;
begin
  if tg_op = 'INSERT' then
    -- Pareja ajena: no se revisa nada más (para no revelar quién existe allá); la rechaza RLS.
    if auth.uid() is not null and new.couple_id is distinct from public.my_couple() then
      return new;
    end if;
    new.added_by := coalesce(auth.uid(), new.added_by);
    new.created_at := now();
    if not exists (select 1 from public.members m where m.user_id = new.about and m.couple_id = new.couple_id) then
      raise exception 'Esa persona no es de la pareja';
    end if;
    -- Si lo anota la pareja, no puede quedar visible: solo lo decide quien tiene el método.
    if new.about is distinct from new.added_by then
      new.visible := false;
    end if;
  else
    new.couple_id := old.couple_id; new.about := old.about;
    -- added_by solo puede quedar vacío (lo hace Postgres al borrar la cuenta de quien anotó).
    new.added_by := case when new.added_by is null then null else old.added_by end;
    new.created_at := old.created_at;
    -- Si quien tiene el método corrige algo que anotó la otra persona, la anotación pasa a ser suya:
    -- así lo que escriba solo lo ve la pareja si lo marca como visible.
    if auth.uid() = old.about and (new.method, new.since, new.note) is distinct from (old.method, old.since, old.note) then
      new.added_by := auth.uid();
    end if;
    if auth.uid() is not null and auth.uid() is distinct from old.about then
      new.method := old.method; new.since := old.since; new.visible := old.visible;
    end if;
  end if;
  if new.since is not null and (new.since < date '2000-01-01' or new.since > hoy + 1) then
    raise exception 'Esa fecha no es válida';
  end if;
  if new.until is not null and (new.until < date '2000-01-01' or new.until > hoy + 1) then
    raise exception 'Esa fecha no es válida';
  end if;
  if new.since is not null and new.until is not null and new.until < new.since then
    raise exception 'La fecha de fin no puede ser antes del inicio';
  end if;
  return new;
end $$;
revoke execute on function public.contraception_guard() from public, anon, authenticated;
drop trigger if exists contraception_guard on public.contraception;
create trigger contraception_guard before insert or update on public.contraception
  for each row execute function public.contraception_guard();

-- ---------- 3. Tope de filas por pareja ----------
drop trigger if exists cap_rows on public.contraception;
create trigger cap_rows before insert on public.contraception
  for each row execute function public.row_cap('200');

-- ---------- 4. Políticas (RLS por pareja) ----------
drop policy if exists contraception_read on public.contraception;
create policy contraception_read on public.contraception for select to authenticated
  using (couple_id = public.my_couple() and (about = auth.uid() or added_by = auth.uid() or visible));

drop policy if exists contraception_add on public.contraception;
create policy contraception_add on public.contraception for insert to authenticated
  with check (couple_id = public.my_couple() and (about = auth.uid() or public.cycle_partner_can_log(about)));

drop policy if exists contraception_edit on public.contraception;
create policy contraception_edit on public.contraception for update to authenticated
  using (about = auth.uid() or (added_by = auth.uid() and public.cycle_partner_can_log(about)))
  with check (couple_id = public.my_couple() and (about = auth.uid() or (added_by = auth.uid() and public.cycle_partner_can_log(about))));

drop policy if exists contraception_del on public.contraception;
create policy contraception_del on public.contraception for delete to authenticated
  using (couple_id = public.my_couple() and (about = auth.uid() or (added_by = auth.uid() and public.cycle_partner_can_log(about))));

-- Al ocultar o borrar algo que la pareja veía, el "en vivo" no le avisa (RLS ya no la deja ver la fila):
-- se toca cycle_settings para que su app vuelva a cargar y deje de mostrarlo.
create or replace function public.contraception_hide_bump() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.visible and (tg_op = 'DELETE' or not new.visible) then
    update public.cycle_settings set updated_at = now() where user_id = old.about;
  end if;
  return null;
end $$;
revoke execute on function public.contraception_hide_bump() from public, anon, authenticated;
drop trigger if exists contraception_hide_bump on public.contraception;
create trigger contraception_hide_bump after update or delete on public.contraception
  for each row execute function public.contraception_hide_bump();

-- ---------- 5. En vivo (idempotente) ----------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'contraception') then
    alter publication supabase_realtime add table public.contraception;
  end if;
end $$;
