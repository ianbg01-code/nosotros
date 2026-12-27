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
