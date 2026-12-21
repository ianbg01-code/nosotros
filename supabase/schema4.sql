-- Nosotros · funciones útiles: próxima vez que se ven, lista compartida y cuentas
-- Correr después de schema3.sql. Se puede correr más de una vez.

-- Próxima vez que se ven (cuenta regresiva en el inicio).
alter table public.couples add column if not exists meet_at timestamptz;
alter table public.couples add column if not exists meet_note text check (char_length(meet_note) <= 60);

-- Lista compartida (súper, pendientes): usa la misma tabla de planes con otro tipo.
alter table public.plans drop constraint if exists plans_kind_check;
alter table public.plans add constraint plans_kind_check check (kind in ('plan', 'cita', 'compra'));

-- Cuentas: quién pagó qué y cómo se divide.
create table if not exists public.expenses (
  id bigint generated always as identity primary key,
  couple_id uuid not null default public.my_couple() references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  paid_by uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  amount numeric(10, 2) not null check (amount > 0 and amount < 1000000),
  split text not null default 'mitad' check (split in ('mitad', 'todo')),
  spent_on date not null default (now() at time zone 'America/Monterrey')::date,
  settled boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists expenses_couple on public.expenses (couple_id, settled, spent_on desc);
alter table public.expenses enable row level security;
drop policy if exists expenses_read on public.expenses;
drop policy if exists expenses_add on public.expenses;
drop policy if exists expenses_edit on public.expenses;
drop policy if exists expenses_del on public.expenses;
create policy expenses_read on public.expenses for select to authenticated using (couple_id = public.my_couple());
create policy expenses_add on public.expenses for insert to authenticated with check (
  user_id = auth.uid() and couple_id = public.my_couple()
  and exists (select 1 from public.members m where m.user_id = paid_by and m.couple_id = public.my_couple()));
create policy expenses_edit on public.expenses for update to authenticated using (couple_id = public.my_couple())
  with check (couple_id = public.my_couple() and exists (select 1 from public.members m where m.user_id = paid_by and m.couple_id = public.my_couple()));
create policy expenses_del on public.expenses for delete to authenticated using (couple_id = public.my_couple());

drop trigger if exists cap_rows on public.expenses;
create trigger cap_rows before insert on public.expenses for each row execute function public.row_cap('5000');

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'expenses') then
    alter publication supabase_realtime add table public.expenses;
  end if;
end $$;
