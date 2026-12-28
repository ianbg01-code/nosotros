-- Nosotros · ciclo: permitir que la pareja anote inicio y fin
-- Correr después de schema9.sql. Se puede correr más de una vez.
-- Solo funciona si la dueña activa "Compartir" y además "Permitir que <pareja> anote".
-- La pareja solo puede: agregar un día de inicio, marcar el fin, y borrar lo que ella (la pareja) agregó.
-- Nunca toca síntomas, notas, temperatura ni ajustes. Cada fecha guarda quién la anotó (added_by).

alter table public.cycle_settings add column if not exists partner_log boolean not null default false;
alter table public.cycle_days add column if not exists added_by uuid references auth.users on delete set null;

-- ¿La dueña de este ciclo deja que su pareja (quien llama) anote fechas?
create or replace function public.cycle_partner_can_log(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select owner <> auth.uid() and exists (
    select 1 from public.cycle_settings
    where user_id = owner and share and partner_log and couple_id = public.my_couple()
  )
$$;
revoke execute on function public.cycle_partner_can_log(uuid) from public, anon;
grant execute on function public.cycle_partner_can_log(uuid) to authenticated;

-- Guarda quién anotó y limita lo que la pareja puede cambiar en una fila que no es suya.
create or replace function public.cycle_days_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.added_by := coalesce(auth.uid(), new.added_by);
  elsif auth.uid() is not null and auth.uid() <> old.user_id then
    -- La pareja solo puede cambiar el día de fin.
    if new.user_id <> old.user_id or new.couple_id <> old.couple_id or new.start_date <> old.start_date then
      raise exception 'Solo puedes marcar el día en que terminó' using errcode = '42501';
    end if;
    new.added_by := old.added_by;
  else
    new.added_by := old.added_by;
  end if;
  return new;
end $$;
revoke execute on function public.cycle_days_guard() from public, anon, authenticated;

drop trigger if exists cycle_days_guard on public.cycle_days;
create trigger cycle_days_guard
  before insert or update on public.cycle_days
  for each row execute function public.cycle_days_guard();

drop policy if exists cycle_add on public.cycle_days;
drop policy if exists cycle_edit on public.cycle_days;
drop policy if exists cycle_del on public.cycle_days;
create policy cycle_add on public.cycle_days for insert to authenticated
  with check (couple_id = public.my_couple() and (user_id = auth.uid() or public.cycle_partner_can_log(user_id)));
create policy cycle_edit on public.cycle_days for update to authenticated
  using (user_id = auth.uid() or public.cycle_partner_can_log(user_id))
  with check (couple_id = public.my_couple() and (user_id = auth.uid() or public.cycle_partner_can_log(user_id)));
create policy cycle_del on public.cycle_days for delete to authenticated
  using (user_id = auth.uid() or (added_by = auth.uid() and public.cycle_partner_can_log(user_id)));
