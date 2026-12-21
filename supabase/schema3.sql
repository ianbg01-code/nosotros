-- Nosotros · límites de seguridad (correr después de schema.sql y schema2.sql)
-- Pone topes para que nada pueda llenar el espacio gratis por error o por abuso.
-- Se puede correr más de una vez sin romper nada.

-- Fotos: solo JPEG (la app siempre comprime a JPEG) y máximo 4 MB por archivo.
update storage.buckets set file_size_limit = 4194304, allowed_mime_types = array['image/jpeg'] where id = 'fotos';

-- Máximo 5,000 archivos por pareja (cada foto guarda la grande y una miniatura).
create or replace function public.couple_file_count() returns int
language sql stable security definer set search_path = public, storage as $$
  select count(*)::int from storage.objects
  where bucket_id = 'fotos' and (storage.foldername(name))[1] = public.my_couple()::text
$$;
revoke execute on function public.couple_file_count() from public, anon;
grant execute on function public.couple_file_count() to authenticated;
drop policy if exists nosotros_fotos_add on storage.objects;
create policy nosotros_fotos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.my_couple()::text
              and public.couple_file_count() < 5000);

-- Tope de filas por pareja en cada sección.
create or replace function public.row_cap() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; cap int := tg_argv[0]::int;
begin
  execute format('select count(*) from public.%I where couple_id = $1', tg_table_name) into n using new.couple_id;
  if n >= cap then raise exception 'Llegaron al límite de % en esta sección', cap; end if;
  return new;
end $$;
revoke execute on function public.row_cap() from public, anon, authenticated;

do $$
declare r record;
begin
  for r in select * from (values ('photos', 2500), ('letters', 3000), ('moments', 2000), ('plans', 2000),
                                 ('wishes', 1000), ('likes', 2000), ('phrases', 1000), ('events', 500)) v(t, cap) loop
    execute format('drop trigger if exists cap_rows on public.%I', r.t);
    execute format('create trigger cap_rows before insert on public.%I for each row execute function public.row_cap(%L)', r.t, r.cap::text);
  end loop;
end $$;

-- Toques y cambios de ánimo: máximo 300 por persona al día (evita que algo se quede mandando sin parar).
create index if not exists activity_user_time on public.activity (user_id, created_at desc);
create or replace function public.activity_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.activity where user_id = new.user_id and created_at > now() - interval '1 day') >= 300 then
    raise exception 'Muchos toques por hoy, descansa un ratito';
  end if;
  return new;
end $$;
revoke execute on function public.activity_rate() from public, anon, authenticated;
drop trigger if exists activity_rate on public.activity;
create trigger activity_rate before insert on public.activity for each row execute function public.activity_rate();

-- Respuestas: una por día y solo de los últimos 2 días (no se pueden llenar fechas futuras).
alter table public.answers drop constraint if exists answers_recent;
alter table public.answers add constraint answers_recent check (qday <= (created_at at time zone 'America/Monterrey')::date + 1) not valid;
