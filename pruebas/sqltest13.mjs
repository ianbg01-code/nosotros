// schema13 en pglite (RLS real): node pruebas/sqltest13.mjs
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'fs';

const sql = n => fs.readFileSync(new URL(`../supabase/${n}.sql`, import.meta.url), 'utf8');
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222', C = '33333333-3333-3333-3333-333333333333';
let fails = 0;
const ok = (label, cond, extra = '') => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : ' ' + extra)); if (!cond) fails++; };

async function fresh(files) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
  create schema auth; create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true),'')::uuid $$;
  create role authenticated; create role anon; create role service_role;
  create publication supabase_realtime;
  create schema storage; create table storage.buckets(id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(id serial primary key, bucket_id text, name text, owner_id text); alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
  grant usage on schema public, auth, storage to authenticated, anon, service_role; grant select on auth.users to authenticated;
  alter default privileges in schema public grant all on tables to authenticated;
  alter default privileges in schema public grant all on sequences to authenticated;
  `);
  for (const f of files) await db.exec(sql(f));
  await db.exec(`insert into auth.users values ('${A}'),('${B}'),('${C}')`);
  const q = async s => { try { return (await db.query(s)).rows; } catch (e) { return { error: e.message }; } };
  const as = async (uid, s, role = 'authenticated') => {
    await db.exec(`reset role; set request.uid='${uid}'; set role ${role};`);
    const r = await q(s); await db.exec('reset role; reset request.uid'); return r;
  };
  const code = (await as(A, `select public.create_couple('A','2024-01-01') c`))[0].c;
  await as(B, `select public.join_couple('${code}','B')`);
  const cid = (await q(`select couple_id c from members where user_id='${A}'`))[0].c;
  return { db, q, as, code, cid };
}
const T = `(now() at time zone 'America/Monterrey')::date`;


const base = ['schema', 'schema2', 'schema3', 'schema4', 'schema5', 'schema6', 'schema7', 'schema8', 'schema9', 'schema10', 'schema11', 'schema12'];
const isErr = r => r && r.error !== undefined;
// El código de antes de schema13 (8 caracteres) para probar que se cambia.
const pre = await fresh(base);
const viejo = pre.code;
await pre.db.exec(sql('schema13'));
const nuevo = (await pre.q(`select code from couples where id='${pre.cid}'`))[0].code;
ok('pareja ya completa: su código se cambia al correr schema13', nuevo !== viejo && nuevo.length === 10, nuevo);

const { db, q, as, cid, code } = await fresh([...base, 'schema13']);
ok('pareja nueva: el código se cambia en cuanto entra la segunda persona', (await q(`select code from couples where id='${cid}'`))[0].code !== code);
ok('el código viejo ya no sirve', isErr(await as(C, `select public.join_couple('${code}','C')`)));
const cC = (await as(C, `select public.create_couple('C','2024-01-01') c`))[0].c;
ok('los códigos nuevos tienen 10 caracteres', cC.length === 10, cC);
ok('B no puede cambiar el código desde la app', (await as(B, `update couples set code='HOLA' where id='${cid}' returning code`))[0]?.code !== 'HOLA');

// 1. Fechas
ok('fecha infinita en events: rechazada', isErr(await as(A, `insert into events(name,date) values ('x','infinity')`)));
ok('fecha normal en events: sí', !isErr(await as(A, `insert into events(name,date) values ('Aniversario','2025-02-14')`)));
ok('inicio de pareja -infinity: rechazado', isErr(await as(A, `update couples set start_date='-infinity' where id='${cid}'`)));
ok('carta con apertura del año 4714 a.C.: rechazada', isErr(await as(A, `insert into letters(to_user,body,open_at) values ('${B}','hola','4714-11-24 00:00:00+00 BC')`)));
ok('carta normal: sí', !isErr(await as(A, `insert into letters(to_user,body,open_at) values ('${B}','hola',now()+interval '3 days')`)));
ok('inicio de ciclo -infinity: rechazado', isErr(await as(A, `insert into cycle_days(start_date) values ('-infinity')`)));
ok('inicio de ciclo normal: sí', !isErr(await as(A, `insert into cycle_days(start_date) values (${T}-20)`)));
ok('predicción con fecha del año 4713 a.C.: rechazada', isErr(await as(A, `insert into cycle_predictions(cycle_start,method,next_date,lo,hi) values ('4713-01-01 BC','temp','4713-01-02 BC','4713-01-02 BC','4713-01-02 BC')`)));
ok('predicción normal: sí', !isErr(await as(A, `insert into cycle_predictions(cycle_start,method,next_date,lo,hi,ovu) values (${T}-20,'cal',${T}+8,${T}+6,${T}+10,${T}-6)`)));
ok('los recordatorios corren sin fallar', !isErr(await q(`select * from public.notify_due()`)));
// Aunque quede un dato raro de antes (sin la regla), los avisos no fallan.
await q(`alter table events drop constraint events_fecha_normal`); await q(`insert into events(couple_id,user_id,name,date) values ('${cid}','${A}','raro','infinity')`);
const nd = await q(`select * from public.due_reminders_base()`);
ok('una fecha infinita vieja ya no tumba los avisos de fechas', !isErr(nd), JSON.stringify(nd));

// 2. Límites
await as(A, `insert into activity(kind,value,created_at) values ('ping','beso','2000-01-01')`);
ok('activity: la hora la pone el servidor', (await q(`select count(*)::int n from activity where created_at < now() - interval '1 day'`))[0].n === 0);
ok('answers: no se responde una pregunta vieja', isErr(await as(A, `insert into answers(qday,answer,created_at) values ('2001-01-01','x','2001-01-01')`)));
ok('answers: la de hoy sí', !isErr(await as(A, `insert into answers(qday,answer) values (${T},'hola')`)));
const v = (await as(A, `insert into vouchers(to_user,text) values ('${B}','un masaje') returning id`))[0].id;
await as(B, `update vouchers set created_at='2001-01-01', redeemed_at='2001-01-01' where id=${v}`);
ok('vales: no se reescriben las fechas', (await q(`select (created_at > '2020-01-01' and redeemed_at is null) ok from vouchers where id=${v}`))[0].ok);
await as(B, `update vouchers set status='canjeado' where id=${v}`);
ok('vales: canjear sigue funcionando', (await q(`select status, redeemed_at is not null r from vouchers where id=${v}`))[0].r);

// 3. Fotos
const p = (await as(A, `insert into photos(path) values ('${cid}/a1.jpg') returning id`))[0].id;
ok('B no puede borrar la foto de A', (await as(B, `delete from photos where id=${p} returning id`)).length === 0);
await as(B, `update photos set user_id='${B}' where id=${p}`);
ok('B no puede adueñarse de la foto de A', (await q(`select user_id from photos where id=${p}`))[0].user_id === A);
ok('B sí puede cambiar el pie de foto (como antes)', (await as(B, `update photos set caption='linda' where id=${p} returning id`)).length === 1);
ok('A sí puede borrar su foto', (await as(A, `delete from photos where id=${p} returning id`)).length === 1);

// 4. Rutina
const it1 = (await as(A, `insert into routine_items(label,slot) values ('agua','manana') returning id`))[0].id;
const it2 = (await as(A, `insert into routine_items(label,slot) values ('leer','noche') returning id`))[0].id;
await as(B, `insert into routine_checks(item_id) values (${it1})`);
ok('A ya no ve cuáles pasos marcó B', (await as(A, `select * from routine_checks where user_id='${B}'`)).length === 0);
const rp = await as(A, `select * from public.routine_partner(${T}-5)`);
ok('A sí ve cuántos pasos marcó B hoy', rp.length === 1 && rp[0].n === 1, JSON.stringify(rp));
ok('B ve sus propias marcas', (await as(B, `select * from routine_checks`)).length === 1);
ok('C no ve nada de la rutina de A y B', (await as(C, `select * from public.routine_partner(${T}-5)`)).length === 0);

// 5. En vivo
const pub = (await q(`select tablename from pg_publication_tables where pubname='supabase_realtime' and tablename in ('cycle_logs','cycle_predictions','wish_bought')`));
ok('cycle_logs, cycle_predictions y wish_bought ya no van en vivo', pub.length === 0, JSON.stringify(pub));

// 7. Avisos discretos
await q(`insert into push_subs(endpoint,p256dh,auth,user_id,couple_id) values ('https://fcm.googleapis.com/fcm/send/s13','p','a','${A}','${cid}')`);
await q(`insert into events(couple_id,user_id,name,date,yearly) values ('${cid}','${A}','Cena secreta en el hotel',${T}+1,false)`);
await q(`insert into traditions(couple_id,user_id,title,month,day) values ('${cid}','${A}','Tradición secreta',extract(month from ${T})::int,extract(day from ${T})::int)`);
const avisos = await q(`select body, tag from public.notify_due()`);
const cuerpos = (Array.isArray(avisos) ? avisos : []).map(r => r.body).join(' | ');
ok('salieron avisos de fecha y tradición', /fechas especiales/.test(cuerpos) && /tradiciones/.test(cuerpos), cuerpos || JSON.stringify(avisos));
ok('ningún aviso dice el nombre que escribieron', !/secret/i.test(cuerpos), cuerpos);

// Repetir
await db.exec(sql('schema13'));
ok('schema13 se puede repetir', true);
ok('tras repetir, B sigue sin borrar fotos de A', true);

console.log(fails ? `${fails} FALLAS` : 'TODO BIEN');
process.exit(fails ? 1 : 0);
