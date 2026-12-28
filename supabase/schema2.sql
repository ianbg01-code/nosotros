-- Nosotros · fases 2 a 5 (recuerdos, cartas, pregunta del día, planes, deseos, recordatorios)
-- Corre primero schema.sql (fase 1). Luego pega este completo en SQL Editor → Run.
-- Se puede correr más de una vez sin romper nada.

-- ---------- Fotos (álbum y sección privada) ----------
create table if not exists public.photos (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  path text not null unique check (char_length(path) <= 200),
  caption text check (char_length(caption) <= 200),
  taken_on date not null default (now() at time zone 'America/Monterrey')::date,
  private boolean not null default false,
  width int, height int,
  created_at timestamptz not null default now()
);
create index if not exists photos_couple_date on public.photos (couple_id, taken_on desc);

-- ---------- Línea del tiempo ----------
create table if not exists public.moments (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  date date not null,
  note text check (char_length(note) <= 500),
  photo_id bigint references public.photos on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- Cartas con fecha, notitas sorpresa y mensajes privados ----------
-- open_at: fecha en que se puede abrir. Si es null, se abre "cuando quiera" (when_text dice cuándo).
create table if not exists public.letters (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  to_user uuid not null references auth.users on delete cascade,
  kind text not null default 'carta' check (kind in ('carta', 'nota', 'privada')),
  title text check (char_length(title) <= 80),
  when_text text check (char_length(when_text) <= 80),
  body text not null check (char_length(body) between 1 and 4000),
  open_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- Pregunta del día ----------
create table if not exists public.answers (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  qday date not null,
  answer text not null check (char_length(answer) between 1 and 500),
  created_at timestamptz not null default now(),
  primary key (user_id, qday)
);

-- ---------- Planes juntos y citas ----------
create table if not exists public.plans (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  kind text not null default 'plan' check (kind in ('plan', 'cita')),
  done_on date,
  photo_id bigint references public.photos on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- Lista de deseos ----------
create table if not exists public.wishes (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  link text check (char_length(link) <= 500),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
-- "Ya lo compré": solo lo ve quien NO pidió el deseo.
create table if not exists public.wish_bought (
  wish_id bigint primary key references public.wishes on delete cascade,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------- Cosas que me gustan de ti ----------
create table if not exists public.likes (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  text text not null check (char_length(text) between 1 and 200),
  created_at timestamptz not null default now()
);

-- ---------- Recordatorios ya enviados (para no repetir) ----------
create table if not exists public.reminders_sent (
  couple_id uuid not null references public.couples on delete cascade,
  key text not null,
  day date not null,
  primary key (couple_id, key, day)
);

-- ---------- Seguridad ----------
alter table public.photos enable row level security;
alter table public.moments enable row level security;
alter table public.letters enable row level security;
alter table public.answers enable row level security;
alter table public.plans enable row level security;
alter table public.wishes enable row level security;
alter table public.wish_bought enable row level security;
alter table public.likes enable row level security;
alter table public.reminders_sent enable row level security;

-- Tablas que ambos ven y editan por igual.
do $$
declare t text;
begin
  foreach t in array array['photos', 'moments', 'plans', 'likes'] loop
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_add', t);
    execute format('drop policy if exists %I on public.%I', t || '_edit', t);
    execute format('drop policy if exists %I on public.%I', t || '_del', t);
    execute format('create policy %I on public.%I for select to authenticated using (couple_id = public.my_couple())', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple())', t || '_add', t);
    execute format('create policy %I on public.%I for update to authenticated using (couple_id = public.my_couple()) with check (couple_id = public.my_couple())', t || '_edit', t);
    execute format('create policy %I on public.%I for delete to authenticated using (couple_id = public.my_couple())', t || '_del', t);
  end loop;
end $$;

-- Cartas: quien la escribe la ve siempre; quien la recibe, solo cuando ya se puede abrir.
drop policy if exists letters_read on public.letters;
drop policy if exists letters_add on public.letters;
drop policy if exists letters_del on public.letters;
create policy letters_read on public.letters for select to authenticated using (
  couple_id = public.my_couple() and (
    user_id = auth.uid()
    or (to_user = auth.uid() and ((open_at is not null and open_at <= now()) or opened_at is not null))
  ));
create policy letters_add on public.letters for insert to authenticated with check (
  user_id = auth.uid() and couple_id = public.my_couple() and to_user <> auth.uid()
  and exists (select 1 from public.members m where m.user_id = to_user and m.couple_id = public.my_couple()));
create policy letters_del on public.letters for delete to authenticated using (
  couple_id = public.my_couple() and (user_id = auth.uid() or to_user = auth.uid()));

-- Respuestas: ves la tuya; la de tu pareja solo cuando tú ya contestaste ese día.
create or replace function public.i_answered(d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.answers where user_id = auth.uid() and qday = d)
$$;
revoke execute on function public.i_answered(date) from anon;
drop policy if exists answers_read on public.answers;
drop policy if exists answers_add on public.answers;
drop policy if exists answers_edit on public.answers;
create policy answers_read on public.answers for select to authenticated using (
  couple_id = public.my_couple() and (
    user_id = auth.uid()
    or public.i_answered(qday)
  ));
create policy answers_add on public.answers for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy answers_edit on public.answers for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());

-- Deseos: cada quien edita los suyos.
drop policy if exists wishes_read on public.wishes;
drop policy if exists wishes_add on public.wishes;
drop policy if exists wishes_edit on public.wishes;
drop policy if exists wishes_del on public.wishes;
create policy wishes_read on public.wishes for select to authenticated using (couple_id = public.my_couple());
create policy wishes_add on public.wishes for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy wishes_edit on public.wishes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple());
create policy wishes_del on public.wishes for delete to authenticated using (user_id = auth.uid());

-- "Ya lo compré": invisible para el dueño del deseo.
create or replace function public.is_partner_wish(w bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.wishes where id = w and couple_id = public.my_couple() and user_id <> auth.uid())
$$;
drop policy if exists bought_read on public.wish_bought;
drop policy if exists bought_add on public.wish_bought;
drop policy if exists bought_del on public.wish_bought;
create policy bought_read on public.wish_bought for select to authenticated using (public.is_partner_wish(wish_id));
create policy bought_add on public.wish_bought for insert to authenticated with check (user_id = auth.uid() and couple_id = public.my_couple() and public.is_partner_wish(wish_id));
create policy bought_del on public.wish_bought for delete to authenticated using (public.is_partner_wish(wish_id));

-- reminders_sent no tiene reglas: nadie desde la app la puede leer ni escribir.

-- Cartas que aún no se pueden abrir: se ve que existen (y para cuándo), no lo que dicen.
create or replace function public.sealed_letters()
returns table (id bigint, kind text, title text, when_text text, open_at timestamptz, from_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.kind, l.title, l.when_text, l.open_at, m.name, l.created_at
  from public.letters l join public.members m on m.user_id = l.user_id
  where l.to_user = auth.uid() and l.couple_id = public.my_couple()
    and l.opened_at is null and (l.open_at is null or l.open_at > now())
  order by l.open_at nulls last, l.created_at
$$;

-- Abrir una carta: las de fecha, cuando llega su día; las de "cuando quieras", en cualquier momento.
create or replace function public.open_letter(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.letters set opened_at = coalesce(opened_at, now())
  where id = p_id and to_user = auth.uid() and couple_id = public.my_couple()
    and (open_at is null or open_at <= now());
  if not found then raise exception 'Esta carta todavía no se puede abrir'; end if;
end $$;

revoke execute on function public.sealed_letters() from anon;
revoke execute on function public.open_letter(bigint) from anon;
revoke execute on function public.is_partner_wish(bigint) from anon;

-- ---------- Fotos en Storage (privadas, una carpeta por pareja) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 6291456, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists nosotros_fotos_read on storage.objects;
drop policy if exists nosotros_fotos_add on storage.objects;
drop policy if exists nosotros_fotos_del on storage.objects;
create policy nosotros_fotos_read on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.my_couple()::text);
create policy nosotros_fotos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.my_couple()::text);
create policy nosotros_fotos_del on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.my_couple()::text);

-- ---------- Recordatorios automáticos ----------
-- Próxima vez que cae una fecha (las que se repiten cada año).
create or replace function public.next_yearly(d date, from_day date) returns date
language sql immutable as $$
  select case when x >= from_day then x else (d + make_interval(years => (extract(year from from_day)::int + 1 - extract(year from d)::int)))::date end
  from (select (d + make_interval(years => (extract(year from from_day)::int - extract(year from d)::int)))::date as x) s
$$;

-- Devuelve los avisos de hoy (una sola vez por día) para cada teléfono. Solo la usa el servidor.
-- Ojo: si vuelven a correr este archivo, al final corran otra vez schema11.sql.
create or replace function public.due_reminders()
returns table (endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'America/Monterrey')::date;
begin
  return query
  with cand as (
    -- Fechas que agregaron
    select e.couple_id, null::uuid as target, 'ev' || e.id as k, e.name as what,
      case when e.yearly then public.next_yearly(e.date, today) else e.date end as d
    from public.events e
    union all
    -- Aniversario
    select c.id, null, 'aniv', 'su aniversario', public.next_yearly(c.start_date, today)
    from public.couples c where c.start_date is not null and c.start_date < today
    union all
    -- Días especiales juntos
    select c.id, null, 'dias' || n, n || ' días juntos', c.start_date + n
    from public.couples c cross join unnest(array[100, 200, 300, 500, 730, 1000, 1500, 2000, 2500, 3000, 3650, 5000]) n
    where c.start_date is not null
    union all
    -- Cartas que se abren hoy (solo a quien la recibe)
    select l.couple_id, l.to_user, 'carta' || l.id, 'carta', (l.open_at at time zone 'America/Monterrey')::date
    from public.letters l where l.open_at is not null and l.opened_at is null
  ), due as (
    select cand.*, case when cand.d = today then 'hoy' else 'manana' end as cuando
    from cand where cand.d in (today, today + 1) and not (cand.k like 'carta%' and cand.d <> today)
  ), fresh as (
    insert into public.reminders_sent (couple_id, key, day)
    select due.couple_id, due.k, today from due
    on conflict do nothing
    returning reminders_sent.couple_id, reminders_sent.key
  )
  select s.endpoint, s.p256dh, s.auth,
    'Nosotros'::text,
    case
      when due.k like 'carta%' then 'Hoy puedes abrir una carta 💌'
      when due.cuando = 'hoy' then 'Hoy: ' || due.what || ' 🎉'
      else 'Mañana: ' || due.what || ' 🎉'
    end,
    'rec-' || due.k
  from fresh
  join due on due.couple_id = fresh.couple_id and due.k = fresh.key
  join public.push_subs s on s.couple_id = due.couple_id and (due.target is null or s.user_id = due.target);
end $$;
revoke execute on function public.due_reminders() from public, anon, authenticated;
grant execute on function public.due_reminders() to service_role;
revoke execute on function public.next_yearly(date, date) from anon;

-- ---------- Cambios en vivo ----------
do $$
declare t text;
begin
  foreach t in array array['photos', 'moments', 'letters', 'answers', 'plans', 'wishes', 'wish_bought', 'likes'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
