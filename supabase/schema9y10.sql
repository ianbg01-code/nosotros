-- Nosotros · ciclo: registro diario, compartir selectivo y modo de predicción
-- Correr después de schema8.sql (o de schema6a8.sql). Se puede correr más de una vez.

alter table public.cycle_settings add column if not exists mode text not null default 'normal';
alter table public.cycle_settings add column if not exists share_mood boolean not null default false;
alter table public.cycle_settings add column if not exists share_symptoms boolean not null default false;
alter table public.cycle_settings add column if not exists precise boolean not null default false;
alter table public.cycle_settings drop constraint if exists cycle_settings_mode;
alter table public.cycle_settings add constraint cycle_settings_mode check (mode in ('normal', 'hormonal', 'paused'));

create table if not exists public.cycle_logs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  day date not null check (day >= date '2000-01-01'),
  flow smallint check (flow between 1 and 4),
  pain smallint check (pain between 1 and 3),
  moods text[] not null default '{}' check (cardinality(moods) <= 6
    and moods <@ array['tranquila','feliz','con_energia','sensible','irritable','triste','ansiosa','cansada']::text[]),
  symptoms text[] not null default '{}' check (cardinality(symptoms) <= 9
    and symptoms <@ array['cabeza','espalda','hinchazon','senos','nauseas','antojos','acne','sueno_malo','digestion']::text[]),
  help text[] not null default '{}' check (cardinality(help) <= 6
    and help <@ array['abrazo','platicar','espacio','distraccion','antojo','descanso']::text[]),
  note text check (note is null or char_length(note) <= 500),
  share_note boolean not null default false,
  private boolean not null default false,
  temp numeric(4,2) check (temp between 34 and 39.99),
  temp_skip boolean not null default false,
  lh smallint check (lh between 0 and 1),
  mucus smallint check (mucus between 1 and 4),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Predicciones guardadas: 'cal' queda congelada (mide aciertos); temp/lh/moco las ve la pareja si se comparte.
create table if not exists public.cycle_predictions (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  cycle_start date not null,
  method text not null check (method in ('cal','temp','lh','moco')),
  next_date date not null,
  lo date not null,
  hi date not null,
  ovu date,
  made_at timestamptz not null default now(),
  primary key (user_id, cycle_start, method),
  check (lo <= next_date and next_date <= hi and next_date > cycle_start)
);
alter table public.cycle_predictions enable row level security;
drop policy if exists cypred_read on public.cycle_predictions;
drop policy if exists cypred_add on public.cycle_predictions;
drop policy if exists cypred_edit on public.cycle_predictions;
drop policy if exists cypred_del on public.cycle_predictions;
create policy cypred_read on public.cycle_predictions for select to authenticated
  using (user_id = auth.uid() or (couple_id = public.my_couple() and public.cycle_shared(user_id)));
create policy cypred_add on public.cycle_predictions for insert to authenticated
  with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy cypred_edit on public.cycle_predictions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy cypred_del on public.cycle_predictions for delete to authenticated using (user_id = auth.uid());
drop trigger if exists cap_rows on public.cycle_predictions;
create trigger cap_rows before insert on public.cycle_predictions
  for each row execute function public.row_cap('2000');

alter table public.cycle_logs enable row level security;

drop policy if exists cylog_read on public.cycle_logs;
drop policy if exists cylog_add on public.cycle_logs;
drop policy if exists cylog_edit on public.cycle_logs;
drop policy if exists cylog_del on public.cycle_logs;
-- Solo la dueña toca la tabla. La pareja lee únicamente por partner_cycle_today().
create policy cylog_read on public.cycle_logs for select to authenticated using (user_id = auth.uid());
create policy cylog_add on public.cycle_logs for insert to authenticated
  with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy cylog_edit on public.cycle_logs for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy cylog_del on public.cycle_logs for delete to authenticated using (user_id = auth.uid());

create or replace function public.cycle_log_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_tz text;
begin
  select tz into v_tz from public.cycle_settings where user_id = new.user_id;
  if new.day > (now() at time zone coalesce(v_tz, 'America/Monterrey'))::date then
    raise exception 'La fecha no puede ser futura' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.cycle_log_before_write() from public, anon, authenticated;
drop trigger if exists cycle_logs_check on public.cycle_logs;
create trigger cycle_logs_check before insert or update on public.cycle_logs
  for each row execute function public.cycle_log_before_write();

drop trigger if exists cap_rows on public.cycle_logs;
create trigger cap_rows before insert on public.cycle_logs
  for each row execute function public.row_cap('3000');

-- La pareja no ve cycle_logs; si hay algo compartido, se "toca" cycle_settings para que le llegue en vivo.
create or replace function public.cycle_log_bump() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.cycle_settings set updated_at = now()
  where user_id = coalesce(new.user_id, old.user_id) and share;
  return null;
end $$;
revoke execute on function public.cycle_log_bump() from public, anon, authenticated;
drop trigger if exists cycle_logs_bump on public.cycle_logs;
create trigger cycle_logs_bump after insert or update or delete on public.cycle_logs
  for each row execute function public.cycle_log_bump();

-- Lo que la pareja puede ver: solo hoy y ayer, solo lo que ella activó, nunca los días "solo para mí".
create or replace function public.partner_cycle_today()
returns table (day date, flow smallint, pain smallint, moods text[], symptoms text[], help text[], note text)
language sql stable security definer set search_path = public as $$
  select l.day,
    case when s.share_symptoms then l.flow end,
    case when s.share_symptoms then l.pain end,
    case when s.share_mood then l.moods else '{}'::text[] end,
    case when s.share_symptoms then l.symptoms else '{}'::text[] end,
    l.help,
    case when l.share_note then l.note end
  from public.cycle_logs l
  join public.cycle_settings s on s.user_id = l.user_id and s.couple_id = l.couple_id
  where l.couple_id = public.my_couple() and l.user_id <> auth.uid() and s.share and not l.private
    and l.day >= (now() at time zone s.tz)::date - 1
  order by l.day desc
$$;
revoke execute on function public.partner_cycle_today() from public, anon;
grant execute on function public.partner_cycle_today() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['cycle_logs', 'cycle_predictions'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Avisos (mismos textos discretos; mismo cálculo que la app: mediana y lútea de 13 días).
create or replace function public.cycle_reminders()
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = public as $$
begin
  return query
  with starts as (
    select d.user_id, d.couple_id, d.start_date,
      d.start_date - lag(d.start_date) over (partition by d.user_id, d.couple_id order by d.start_date) as gap
    from public.cycle_days d
  ), recent_long as (
    select x.user_id, x.couple_id
    from (select s.*, row_number() over (partition by s.user_id, s.couple_id order by s.start_date desc) as rn
          from starts s where s.gap is not null) x
    where x.rn <= 6 and x.gap between 46 and 90
    group by x.user_id, x.couple_id having count(*) >= 2
  ), valid_gaps as (
    select s.user_id, s.couple_id, s.gap,
      row_number() over (partition by s.user_id, s.couple_id order by s.start_date desc) as grn
    from starts s where s.gap between 18 and 45
  ), lens as (
    select g.user_id, g.couple_id,
      case when count(*) < 3 then round((sum(g.gap) + 28)::numeric / (count(*) + 1))
           else round((percentile_cont(0.5) within group (order by g.gap))::numeric) end::int as len
    from valid_gaps g where g.grn <= 6
    group by g.user_id, g.couple_id
  ), last_info as (
    select s.user_id, s.couple_id, max(s.start_date) as last_start from starts s group by s.user_id, s.couple_id
  ), signal as (
    select distinct on (p.user_id, p.couple_id, p.cycle_start) p.user_id, p.couple_id, p.cycle_start, p.next_date
    from public.cycle_predictions p where p.method <> 'cal'
    order by p.user_id, p.couple_id, p.cycle_start, array_position(array['temp','lh','moco'], p.method)
  ), nxt as (
    select l.user_id, l.couple_id, coalesce(g.next_date, l.last_start + coalesce(a.len, 28)) as next_start,
      coalesce(cs.share, false) as share,
      coalesce(cs.remind, true) as remind,
      coalesce(cs.notify_fertile, false) and coalesce(cs.mode, 'normal') = 'normal' as notify_fertile,
      (now() at time zone coalesce(tzn.name, 'America/Monterrey'))::date as today
    from last_info l
    left join lens a on a.user_id = l.user_id and a.couple_id = l.couple_id
    left join signal g on g.user_id = l.user_id and g.couple_id = l.couple_id and g.cycle_start = l.last_start
    left join public.cycle_settings cs on cs.user_id = l.user_id
    left join pg_timezone_names tzn on tzn.name = cs.tz
    where coalesce(cs.mode, 'normal') <> 'paused'
      and (g.next_date is not null
        or not exists (select 1 from recent_long r where r.user_id = l.user_id and r.couple_id = l.couple_id))
  ), cand as (
    select n.couple_id, n.user_id as target, n.today,
      'ciclo-' || n.user_id || '-ella-' || n.next_start as k,
      'En 2 días podría empezar tu próximo ciclo 🌸' as msg
    from nxt n where n.remind and n.next_start - 2 = n.today
    union all
    select n.couple_id, m.user_id, n.today,
      'ciclo-' || n.user_id || '-pareja-' || n.next_start,
      'Recordatorio de cuidado para estos días 💗 Ábrelo en Nosotros'
    from nxt n join public.members m on m.couple_id = n.couple_id and m.user_id <> n.user_id
    where n.share and n.next_start - 1 = n.today
    union all
    select n.couple_id, m.user_id, n.today,
      'ciclo-' || n.user_id || '-fase-' || n.next_start,
      'Hay una fase nueva en el calendario 💫'
    from nxt n join public.members m on m.couple_id = n.couple_id and m.user_id <> n.user_id
    where n.share and n.notify_fertile and n.next_start - 18 = n.today
  ), deliverable as (
    select cand.* from cand
    where exists (select 1 from public.push_subs ps where ps.user_id = cand.target)
  ), fresh as (
    insert into public.reminders_sent (couple_id, key, day)
    select d.couple_id, d.k, d.today from deliverable d
    on conflict do nothing
    returning reminders_sent.couple_id, reminders_sent.key
  )
  select s.endpoint, s.p256dh, s.auth, 'Nosotros'::text, d.msg, d.k
  from fresh
  join deliverable d on d.couple_id = fresh.couple_id and d.k = fresh.key
  join public.push_subs s on s.user_id = d.target;
end $$;
revoke execute on function public.cycle_reminders() from public, anon, authenticated;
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
