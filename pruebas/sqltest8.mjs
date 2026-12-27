import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'fs';
// Prueba de schema8 con RLS en pglite. Los ERROR que salen son los rechazos esperados.
const db = new PGlite({ extensions: { pgcrypto } });
const q = async (s) => { try { return await db.query(s); } catch (e) { return { error: e.message }; } };
await db.exec(`
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true),'')::uuid $$;
create role authenticated; create role anon; create role service_role;
create publication supabase_realtime;
create schema storage; create table storage.buckets(id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id serial primary key, bucket_id text, name text, owner_id text); alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant usage on schema public, auth, storage to authenticated; grant usage on schema public to anon; grant select on auth.users to authenticated; grant all on storage.objects to authenticated; grant usage, select on all sequences in schema storage to authenticated;
`);
const leer = f => fs.readFileSync(new URL(`../supabase/${f}.sql`, import.meta.url), 'utf8');
await db.exec(leer('schema')); await db.exec(leer('schema2'));
for (const f of ['schema3', 'schema4', 'schema5', 'schema6', 'schema7', 'schema8']) await db.exec(leer(f));
await db.exec(leer('schema8')); // idempotente: segunda corrida sin error
await db.exec(`grant all on all tables in schema public to authenticated; grant all on all sequences in schema public to authenticated; grant execute on all functions in schema public to authenticated;
revoke execute on function public.due_reminders() from authenticated;
revoke execute on function public.tradition_reminders(date) from authenticated;
revoke execute on function public.voucher_reminders(date) from authenticated;
revoke execute on function public.routine_reminders(date) from authenticated;`);

const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222', D = '44444444-4444-4444-4444-444444444444';
await db.exec(`insert into auth.users values ('${A}'),('${B}'),('${D}')`);
const as = async (uid, sql) => { await db.exec(`reset role; set request.uid='${uid}'; set role authenticated;`); const r = await q(sql); await db.exec('reset role'); return r; };
const comoAnon = async (sql) => { await db.exec(`reset role; set role anon;`); const r = await q(sql); await db.exec('reset role'); return r; };
const show = (l, r) => console.log(l.padEnd(52), r.error ? 'ERROR: ' + r.error : JSON.stringify(r.rows));

const code = (await as(A, `select public.create_couple('A', (now() at time zone 'America/Monterrey')::date - 499) c`)).rows[0].c;
await as(B, `select public.join_couple('${code}','B')`);
await as(D, `select public.create_couple('D','2024-01-01')`);
const cid = (await as(A, `select public.my_couple() c`)).rows[0].c;
const cidD = (await as(D, `select public.my_couple() c`)).rows[0].c;
const hoy = (await q(`select ((now() at time zone 'America/Monterrey')::date)::text d`)).rows[0].d;
await db.exec(`insert into push_subs(endpoint,user_id,couple_id,p256dh,auth) values
  ('ep-A','${A}','${cid}','p','a'), ('ep-B','${B}','${cid}','p','b'), ('ep-D','${D}','${cidD}','p','d')`);

// ---------- A7: my_couple cerrada a anónimos ----------
show('A7 anon no ejecuta my_couple (rechazo)', await comoAnon(`select public.my_couple()`));
show('A7 authenticated sí ejecuta my_couple', await as(A, `select public.my_couple() = '${cid}'::uuid ok`));
show('A7 B sigue viendo su membresía (1)', await as(B, `select count(*) from members where user_id = auth.uid()`));

// ---------- A5: Storage, solo el dueño borra ----------
await as(A, `insert into storage.objects(bucket_id,name,owner_id) values ('fotos','${cid}/f1.jpg','${A}'), ('voz','${cid}/v1.m4a','${A}')`);
await as(A, `insert into storage.objects(bucket_id,name,owner_id) values ('voz','${cid}/v2.m4a','${B}')`); // subida por B, insertada por A para la prueba de borrado
show('A5 B no borra foto de A (0 filas)', await as(B, `delete from storage.objects where bucket_id='fotos' and name='${cid}/f1.jpg' returning id`));
show('A5 B no borra audio de A (0 filas)', await as(B, `delete from storage.objects where bucket_id='voz' and name='${cid}/v1.m4a' returning id`));
show('A5 A borra su propia foto', await as(A, `delete from storage.objects where bucket_id='fotos' and name='${cid}/f1.jpg' returning id`));
show('A5 A borra un audio que subió B (0 filas)', await as(A, `delete from storage.objects where bucket_id='voz' and name='${cid}/v2.m4a' returning id`));
show('A5 B borra su propio audio', await as(B, `delete from storage.objects where bucket_id='voz' and name='${cid}/v2.m4a' returning id`));
show('A5 D (otra pareja) no ve objetos (0)', await as(D, `select count(*) from storage.objects`));
show('A5 audio de A sigue en storage (1)', await as(A, `select count(*) from storage.objects where name='${cid}/v1.m4a'`));

// ---------- preferencias de avisos ----------
show('Pref: B activa vales semanales', await as(B, `insert into reminder_prefs(vouchers_weekly) values (true) returning vouchers_weekly`));
show('Pref: A no ve la preferencia de B (0)', await as(A, `select count(*) from reminder_prefs`));
show('Pref: A no la pone a nombre de B (rechazo)', await as(A, `insert into reminder_prefs(user_id,vouchers_weekly) values ('${B}', true)`));
show('Pref: D no la ve (0)', await as(D, `select count(*) from reminder_prefs`));
show('Pref: B la apaga (update propio)', await as(B, `update reminder_prefs set vouchers_weekly = false returning vouchers_weekly`));
show('Pref: B la vuelve a encender', await as(B, `update reminder_prefs set vouchers_weekly = true returning vouchers_weekly`));

// ---------- C3: tradiciones (29 de febrero y un día antes / el mismo día) ----------
await as(A, `insert into traditions(title,month,day) values ('Nuestro 29', 2, 29), ('Primer café', 6, 10)`);
const trad27 = await q(`select endpoint, body, tag from tradition_reminders(date '2027-02-27')`);
show('C3 27-feb 2027: aviso de mañana (29 feb → 28)', trad27);
show('C3 27-feb 2027: segunda vez no repite (0)', await q(`select count(*) from tradition_reminders(date '2027-02-27')`));
show('C3 28-feb 2027: aviso de hoy', await q(`select endpoint, body from tradition_reminders(date '2027-02-28')`));
show('C3 28-feb 2028 (bisiesto): aviso de mañana al 29', await q(`select endpoint, body from tradition_reminders(date '2028-02-28')`));
show('C3 10-jun 2027 y 9-jun: avisos por "Primer café"', await q(`select endpoint, body from tradition_reminders(date '2027-06-09') union all select endpoint, body from tradition_reminders(date '2027-06-10')`));
show('C3 día sin tradiciones (0)', await q(`select count(*) from tradition_reminders(date '2027-03-15')`));
show('C3 tradición de A nunca llega a D (0 de ep-D)', await q(`select count(*) from tradition_reminders(date '2027-02-28') where endpoint='ep-D'`));
show('C3 authenticated no ejecuta tradition_reminders (rechazo)', await as(A, `select * from tradition_reminders()`));

// ---------- C4: vales sin canjear, viernes, una vez por semana, solo si lo activó ----------
show('C4 2027-01-08 es viernes (isodow=5)', await q(`select extract(isodow from date '2027-01-08')::int dow`));
show('C4 A regala un vale a B', await as(A, `insert into vouchers(to_user,text) values ('${B}','Masaje de 20 min') returning id,status`));
show('C4 viernes 8-ene: aviso a B', await q(`select endpoint, body from voucher_reminders(date '2027-01-08')`));
show('C4 mismo viernes otra vez (0)', await q(`select count(*) from voucher_reminders(date '2027-01-08')`));
show('C4 lunes 11-ene (0, no es viernes)', await q(`select count(*) from voucher_reminders(date '2027-01-11')`));
show('C4 viernes 15-ene: otra semana, aviso otra vez', await q(`select endpoint from voucher_reminders(date '2027-01-15')`));
show('C4 B canjea el vale', await as(B, `update vouchers set status='canjeado' where text='Masaje de 20 min' returning status`));
show('C4 viernes 22-ene: ya no hay pendientes (0)', await q(`select count(*) from voucher_reminders(date '2027-01-22')`));
await as(A, `insert into vouchers(to_user,text) values ('${B}','Cena sorpresa') returning id`);
show('C4 A sin pref no recibe (0 para ep-A)', await q(`select count(*) from voucher_reminders(date '2027-01-29') where endpoint='ep-A'`)); // consume la clave de B esa semana (ver siguiente línea)
show('C4 B con pref y vale nuevo recibe (ep-B, otro viernes)', await q(`select endpoint from voucher_reminders(date '2027-02-05')`));

// ---------- C5: rutina a las 9 am a quien tenga pasos sin marcar hoy ----------
show('C5 A agrega paso mañana', await as(A, `insert into routine_items(label,slot) values ('Tomar agua','manana') returning id`));
show('C5 A agrega paso noche', await as(A, `insert into routine_items(label,slot) values ('Caminar','noche') returning id`));
const items = (await as(A, `select id from routine_items order by id`)).rows.map(r => r.id);
show('C5 A marca sus dos pasos', await as(A, `insert into routine_checks(item_id) values (${items[0]}), (${items[1]}) returning item_id`));
show('C5 avisos del día: solo B (ep-B), D no tiene pasos', await q(`select endpoint, body from routine_reminders(date '${hoy}')`));
show('C5 segunda vez hoy no repite (0)', await q(`select count(*) from routine_reminders(date '${hoy}')`));
show('C5 B marca un paso (1 fila)',await as(B, `insert into routine_checks(item_id) values (${items[0]}) returning item_id`));
show('C5 B no marca a nombre de A (rechazo)', await as(B, `insert into routine_checks(user_id,item_id) values ('${A}', ${items[1]})`));
show('C5 D sin pasos: no recibe nada (0 para ep-D)', await q(`select count(*) from routine_reminders(date '${hoy}') where endpoint='ep-D'`));

// ---------- Recordatorio diario completo ----------
show('due_reminders() corre sin error (cuenta)', await q(`select count(*) from due_reminders()`));
show('due_reminders no lo ejecuta authenticated (rechazo)', await as(A, `select count(*) from due_reminders()`));
show('realtime: reminder_prefs en la publicación (1)', await q(`select count(*) from pg_publication_tables where pubname='supabase_realtime' and tablename='reminder_prefs'`));
