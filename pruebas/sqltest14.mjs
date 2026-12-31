// schema14 en pglite (RLS real): node pruebas/sqltest14.mjs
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

const base = ['schema', 'schema2', 'schema3', 'schema4', 'schema5', 'schema6', 'schema7', 'schema8', 'schema9', 'schema10', 'schema11', 'schema12', 'schema13'];
const isErr = r => r && r.error !== undefined;

const { db, q, as, cid } = await fresh([...base, 'schema14']);
// Pareja de C (otra pareja)
await as(C, `select public.create_couple('C','2024-01-01') c`);
const cidC = (await q(`select couple_id c from members where user_id='${C}'`))[0].c;

// 1. Relaciones
const r1 = await as(A, `insert into intimacy(day,protection) values (${T},'condon') returning id`);
ok('A anota una relación', !isErr(r1) && r1.length === 1, JSON.stringify(r1));
const rid = r1[0].id;
ok('B la ve', (await as(B, `select id from intimacy where id=${rid}`)).length === 1);
ok('C (otra pareja) no ve nada', (await as(C, `select id from intimacy`)).length === 0);
ok('fecha futura (+3 días) rechazada', isErr(await as(A, `insert into intimacy(day) values (${T}+3)`)));
ok('fecha de mañana sí', !isErr(await as(A, `insert into intimacy(day) values (${T}+1)`)));
ok('fecha 1990 rechazada', isErr(await as(A, `insert into intimacy(day) values (date '1990-01-01')`)));
await as(A, `insert into intimacy(day,created_at) values (${T},'2001-01-01')`);
const forzado = (await q(`select created_at > '2020-01-01' ok from intimacy where id=${rid}`))[0].ok;
ok('created_at forzado a ahora', forzado);
await as(A, `update intimacy set created_at='2001-01-01' where id=${rid}`);
ok('update no reescribe created_at', (await q(`select created_at > '2020-01-01' ok from intimacy where id=${rid}`))[0].ok);
ok('protección inválida rechazada', isErr(await as(A, `insert into intimacy(day,protection) values (${T},'magia')`)));
ok('nota de más de 200 rechazada', isErr(await as(A, `insert into intimacy(day,note) values (${T},'${'x'.repeat(201)}')`)));
await as(B, `update intimacy set user_id='${B}', couple_id='${cidC}' where id=${rid}`);
const fila = (await q(`select user_id, couple_id from intimacy where id=${rid}`))[0];
ok('nadie puede cambiar user_id/couple_id', fila.user_id === A && fila.couple_id === cid, JSON.stringify(fila));
ok('B puede borrar una relación de A (es de los dos)', (await as(B, `delete from intimacy where id=${rid} returning id`)).length === 1);
const rid2 = (await as(A, `insert into intimacy(day) values (${T}) returning id`))[0].id;

// 2. Pastilla del día siguiente
const e1 = await as(A, `insert into ec_doses(taken_at,kind) values (now(),'levonorgestrel') returning id`);
ok('A anota AE para sí', !isErr(e1) && e1.length === 1, JSON.stringify(e1));
const eid = e1[0].id;
ok('B NO la ve si A no comparte (sin fila en cycle_settings)', (await as(B, `select id from ec_doses where id=${eid}`)).length === 0);
await q(`insert into cycle_settings(user_id,couple_id,share) values ('${A}','${cid}',false)`);
ok('B NO la ve con share=false', (await as(B, `select id from ec_doses where id=${eid}`)).length === 0);
await q(`update cycle_settings set share=true where user_id='${A}'`);
ok('B SÍ la ve si A comparte', (await as(B, `select id from ec_doses where id=${eid}`)).length === 1);
ok('C no la ve', (await as(C, `select id from ec_doses where id=${eid}`)).length === 0);

const e2 = await as(B, `insert into ec_doses(taken_at,taken_by,kind) values (now(),'${A}','ulipristal') returning id`);
ok('B anota una AE con taken_by=A', !isErr(e2) && e2.length === 1, JSON.stringify(e2));
const eid2 = e2[0].id;
ok('B la ve (la anotó él)', (await as(B, `select id from ec_doses where id=${eid2}`)).length === 1);
ok('A la ve', (await as(A, `select id from ec_doses where id=${eid2}`)).length === 1);
ok('taken_by de otra pareja rechazado', isErr(await as(A, `insert into ec_doses(taken_at,taken_by) values (now(),'${C}')`)));
const cc = await as(C, `insert into intimacy(day) values (${T}) returning id`);
ok('intimacy_id de otra pareja rechazado', isErr(await as(A, `insert into ec_doses(taken_at,intimacy_id) values (now(),${cc[0].id})`)));
ok('taken_at de 1990 rechazado', isErr(await as(A, `insert into ec_doses(taken_at) values ('1990-01-01')`)));
ok('taken_at en el futuro lejano rechazado', isErr(await as(A, `insert into ec_doses(taken_at) values (now()+interval '5 days')`)));
const e3 = await as(A, `insert into ec_doses(taken_at,created_at) values (now(),'2001-01-01') returning id`);
ok('ec: created_at forzado a ahora', (await q(`select created_at > '2020-01-01' ok from ec_doses where id=${e3[0].id}`))[0].ok);
ok('ec: nadie cambia user_id/couple_id', !isErr(await as(B, `update ec_doses set user_id='${B}', couple_id='${cidC}' where id=${eid}`))
  && (await q(`select user_id, couple_id from ec_doses where id=${eid}`))[0].couple_id === cid
  && (await q(`select user_id from ec_doses where id=${eid}`))[0].user_id === A);

// Relación ligada: borrar la relación deja intimacy_id en null
const rel = (await as(A, `insert into intimacy(day) values (${T}) returning id`))[0].id;
const ecl = (await as(A, `insert into ec_doses(taken_at,intimacy_id) values (now(),${rel}) returning id`))[0].id;
await as(B, `delete from intimacy where id=${rel}`);
ok('borrar la relación deja intimacy_id en null', (await q(`select intimacy_id from ec_doses where id=${ecl}`))[0].intimacy_id === null);

// 3. Realtime
const pub = await q(`select tablename from pg_publication_tables where pubname='supabase_realtime' and tablename in ('intimacy','ec_doses')`);
ok('ec_doses no está en supabase_realtime', !pub.some(r => r.tablename === 'ec_doses'));
ok('intimacy sí está en supabase_realtime', pub.some(r => r.tablename === 'intimacy'));

// 4. Topes
const caps = await q(`select count(*)::int n from pg_trigger t join pg_class c on c.oid=t.tgrelid where t.tgname='cap_rows' and c.relname in ('intimacy','ec_doses')`);
ok('topes cap_rows existen en intimacy y ec_doses', caps[0].n === 2, JSON.stringify(caps));

// 5. Permisos de funciones de trigger
const fx = await q(`select proname from pg_proc where proname in ('intimacy_guard','ec_doses_guard','ec_doses_bump') and has_function_privilege('authenticated', oid, 'EXECUTE')`);
ok('funciones de trigger cerradas a authenticated', fx.length === 0, JSON.stringify(fx));

// Repetir
await db.exec(sql('schema14'));
ok('schema14 se puede repetir', true);
ok('tras repetir, sigue la regla de B borrando relaciones', (await as(B, `insert into intimacy(day) values (${T}) returning id`)).length === 1);

// 6. Huecos revisados
const uid = async (u, s) => { const r = await as(u, s); return isErr(r) ? r : r[0].id; };
const n = async s => (await q(`select count(*)::int n from ${s}`))[0].n;
// 6a. taken_by queda fijo
const k1 = await uid(B, `insert into ec_doses(taken_at,taken_by) values (now(),'${A}') returning id`);
await as(B, `update ec_doses set taken_by='${B}' where id=${k1}`);
ok('quien anotó no puede cambiar taken_by', (await q(`select taken_by from ec_doses where id=${k1}`))[0].taken_by === A);
await as(A, `update ec_doses set taken_by='${B}' where id=${k1}`);
ok('quien la tomó tampoco puede cambiar taken_by', (await q(`select taken_by from ec_doses where id=${k1}`))[0].taken_by === A);
// 6b. Lo que ella corrige en una anotación de él no le llega si no comparte
await q(`update cycle_settings set share=false where user_id='${A}'`);
await as(A, `update ec_doses set note='solo mío', vomited=true where id=${k1}`);
ok('si ella corrige una anotación de él, sin compartir él ya no la ve', (await as(B, `select id from ec_doses where id=${k1}`)).length === 0);
ok('ella sí la sigue viendo', (await as(A, `select id from ec_doses where id=${k1}`)).length === 1);
ok('él ya no la puede cambiar ni borrar', (await as(B, `update ec_doses set note='x' where id=${k1} returning id`)).length === 0
  && (await as(B, `delete from ec_doses where id=${k1} returning id`)).length === 0);
// 6c. Borrar la relación no le quita la anotación a quien la hizo
const rk = await uid(A, `insert into intimacy(day) values (${T}) returning id`);
const k2 = await uid(B, `insert into ec_doses(taken_at,taken_by,intimacy_id) values (now(),'${A}',${rk}) returning id`);
await as(A, `delete from intimacy where id=${rk}`);
ok('borrar la relación no cambia quién anotó', (await q(`select user_id from ec_doses where id=${k2}`))[0].user_id === B);
// 6d. Ajenos y anónimos no ven, escriben, cambian ni borran; los errores no revelan nada
ok('C no inserta en la pareja ajena', isErr(await as(C, `insert into intimacy(day,couple_id) values (${T},'${cid}')`))
  && isErr(await as(C, `insert into ec_doses(taken_at,couple_id) values (now(),'${cid}')`)));
const sonda = async (tb, ri) => (await as(C, `insert into ec_doses(taken_at,couple_id,taken_by,intimacy_id) values (now(),'${cid}','${tb}',${ri})`)).error;
const s1 = await sonda(A, rid2), s2 = await sonda(C, 999999);
ok('el trigger no sirve para averiguar quién o qué hay en otra pareja', /row-level security/.test(s1) && s1 === s2, `${s1} / ${s2}`);
ok('C no cambia ni borra nada ajeno', (await as(C, `update intimacy set note='x' where couple_id='${cid}' returning id`)).length === 0
  && (await as(C, `update ec_doses set note='x' where couple_id='${cid}' returning id`)).length === 0
  && (await as(C, `delete from intimacy where couple_id='${cid}' returning id`)).length === 0
  && (await as(C, `delete from ec_doses where couple_id='${cid}' returning id`)).length === 0);
const anon = [await as('', `select * from intimacy`, 'anon'), await as('', `select * from ec_doses`, 'anon')];
ok('anon no ve nada', anon.every(r => isErr(r) || r.length === 0), JSON.stringify(anon));
ok('anon no escribe', isErr(await as('', `insert into intimacy(day,couple_id,user_id) values (${T},'${cid}','${A}')`, 'anon'))
  && isErr(await as('', `insert into ec_doses(taken_at,couple_id,user_id,taken_by) values (now(),'${cid}','${A}','${A}')`, 'anon')));
// 6e. El aviso en vivo (cycle_settings) solo se toca si ella comparte
const upd = async () => String((await q(`select updated_at u from cycle_settings where user_id='${A}'`))[0].u.getTime());
const poner = async () => { await db.exec(`alter table cycle_settings disable trigger user; update cycle_settings set updated_at='2001-01-01' where user_id='${A}'; alter table cycle_settings enable trigger user;`); return upd(); };
let t0 = await poner();
await as(A, `insert into ec_doses(taken_at) values (now())`);
ok('sin compartir, la pastilla no toca cycle_settings', (await upd()) === t0);
await q(`update cycle_settings set share=true where user_id='${A}'`);
t0 = await poner();
await as(A, `insert into ec_doses(taken_at) values (now())`);
ok('compartiendo, sí la toca', (await upd()) !== t0);
// 6f. Fechas con zona horaria y valores raros
const conZona = `to_char(now() at time zone 'Etc/GMT+6','YYYY-MM-DD"T"HH24:MI:SS') || '-06:00'`;
ok('taken_at con zona (ahora, -06:00) se acepta', !isErr(await as(A, `insert into ec_doses(taken_at) values ((${conZona})::timestamptz) returning id`)));
ok('infinity rechazado', isErr(await as(A, `insert into ec_doses(taken_at) values ('infinity')`)) && isErr(await as(A, `insert into intimacy(day) values ('infinity')`)));
ok('hoy+2 rechazado', isErr(await as(A, `insert into intimacy(day) values (${T}+2)`)));
ok('intimacy_id null se acepta', !isErr(await as(A, `insert into ec_doses(taken_at,intimacy_id) values (now(),null) returning id`)));
// 6g. "Ella puede borrar todo": sin compartir, con anotaciones de los dos
await q(`update cycle_settings set share=false where user_id='${A}'`);
await as(B, `insert into intimacy(day) values (${T})`);
await as(B, `insert into ec_doses(taken_at,taken_by) values (now(),'${A}')`);
await as(A, `insert into ec_doses(taken_at,taken_by) values (now(),'${B}')`);
await as(A, `delete from intimacy where couple_id='${cid}'`);
await as(A, `delete from ec_doses where couple_id='${cid}'`);
ok('A borra todas las relaciones de la pareja', (await n(`intimacy where couple_id='${cid}'`)) === 0);
ok('A borra sus pastillas, las que anotó él y las que anotó ella', (await n(`ec_doses where taken_by='${A}' or user_id='${A}'`)) === 0);
ok('lo de otra pareja sigue', (await n(`intimacy where couple_id='${cidC}'`)) === 1);

// 7. Repetir schemas anteriores y este
for (const f of ['schema11', 'schema12', 'schema13', 'schema14', 'schema11', 'schema12', 'schema13', 'schema14', 'schema14']) await db.exec(sql(f));
ok('se pueden repetir 11, 12, 13 y 14', true);
ok('tras repetir, notify_due corre', !isErr(await q(`select * from public.notify_due()`)));
const pub2 = (await q(`select tablename from pg_publication_tables where pubname='supabase_realtime'`)).map(r => r.tablename);
ok('tras repetir, en vivo sigue igual', pub2.includes('intimacy') && !pub2.some(t => ['ec_doses', 'cycle_logs', 'cycle_predictions', 'wish_bought'].includes(t)), pub2.join());
ok('tras repetir, funciones de trigger siguen cerradas', (await q(`select 1 from pg_proc where proname in ('intimacy_guard','ec_doses_guard','ec_doses_bump') and (has_function_privilege('authenticated', oid, 'EXECUTE') or has_function_privilege('anon', oid, 'EXECUTE'))`)).length === 0);

// 8. Quien sale de la pareja y cuentas borradas
await q(`update cycle_settings set share=false where user_id='${A}'`);
const rz = await uid(A, `insert into intimacy(day) values (${T}) returning id`);
const zB = await uid(B, `insert into ec_doses(taken_at,taken_by) values (now(),'${A}') returning id`);
const zA = await uid(A, `insert into ec_doses(taken_at,intimacy_id) values (now(),${rz}) returning id`);
await q(`delete from members where user_id='${B}'`);
ok('quien sale de la pareja ya no ve lo que anotó de la otra persona', (await as(B, `select id from ec_doses`)).length === 0
  && (await as(B, `select id from intimacy`)).length === 0);
ok('ni lo borra', (await as(B, `delete from ec_doses where id=${zB} returning id`)).length === 0);
await q(`delete from members where user_id='${A}'`);
ok('quien sale sigue pudiendo borrar su propia pastilla', (await as(A, `delete from ec_doses where id=${zB} returning id`)).length === 1);
const dr = await q(`delete from intimacy where id=${rz}`);
ok('borrar una relación funciona aunque quien tomó la pastilla ya no sea miembro', !isErr(dr)
  && (await q(`select intimacy_id i from ec_doses where id=${zA}`))[0].i === null, JSON.stringify(dr));
await q(`insert into members(user_id,couple_id,name) values ('${A}','${cid}','A'),('${B}','${cid}','B')`);
const rz2 = await uid(B, `insert into intimacy(day) values (${T}) returning id`);
await as(A, `insert into ec_doses(taken_at,intimacy_id) values (now(),${rz2})`);
await as(B, `insert into ec_doses(taken_at,taken_by,intimacy_id) values (now(),'${A}',${rz2})`);
await q(`update cycle_settings set share=true where user_id='${A}'`);
const d1 = await q(`delete from auth.users where id='${B}'`);
ok('se puede borrar la cuenta de quien anotó', !isErr(d1), JSON.stringify(d1));
const quedan = await q(`select count(*)::int n, count(user_id)::int u from ec_doses where taken_by='${A}' and couple_id='${cid}'`);
ok('la pastilla que él anotó de ella se queda, ya sin su nombre', quedan[0].n - quedan[0].u === 1, JSON.stringify(quedan));
const d2 = await q(`delete from auth.users where id='${A}'`);
ok('se puede borrar la cuenta de ella', !isErr(d2), JSON.stringify(d2));
ok('no queda nada de esas cuentas', (await n(`ec_doses where couple_id='${cid}'`)) === 0 && (await n(`intimacy where couple_id='${cid}'`)) === 0);

console.log(fails ? `${fails} FALLAS` : 'TODO BIEN');
process.exit(fails ? 1 : 0);
