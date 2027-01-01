-- schema16: dos ajustes de privacidad (revisión de enero 2027).
-- Se corre en el SQL Editor DESPUÉS de schema15.sql. Es idempotente: se puede correr otra vez sin problema.
-- Si se vuelve a correr cualquier schema anterior, después se corren otra vez 11 a 16.
-- No borra datos de la app.

-- ---------- 1. Rutina: fuera del "en vivo" ----------
-- schema13 dejó que la pareja vea cuántos pasos llevas, no cuáles. Pero al desmarcar un paso, Supabase avisa en vivo con la
-- llave de la fila (persona, paso y día) sin revisar quién puede verla. La cuenta sigue llegando por routine_partner().
do $$
begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'routine_checks') then
    alter publication supabase_realtime drop table public.routine_checks;
  end if;
end $$;

-- ---------- 2. Método: si ella marca que ya lo dejó, tampoco se ve sin su permiso ----------
-- Igual que en schema15, pero la fecha de fin (until) también cuenta como corrección: si la anotación la hizo la pareja
-- y quien tiene el método le pone fin, la anotación pasa a ser suya y solo se ve si la marca como visible.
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
    if auth.uid() = old.about and (new.method, new.since, new.until, new.note) is distinct from (old.method, old.since, old.until, old.note) then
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
