// schema12 en pglite (RLS real): node pruebas/sqltest12.mjs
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
const SUB_A = 'https://fcm.googleapis.com/fcm/send/schema12-a';

const base = ['schema', 'schema2', 'schema3', 'schema4', 'schema5', 'schema6', 'schema7', 'schema8', 'schema9', 'schema10', 'schema11'];
const { db, q, as, cid } = await fresh([...base, 'schema12']);

// ---------- Teléfonos ----------
await as(A, `insert into push_subs(endpoint,p256dh,auth) values ('${SUB_A}','p','a')`);
ok('A registra su teléfono', (await as(A, `select endpoint from push_subs where endpoint='${SUB_A}'`)).length === 1);
ok('B sí ve el teléfono de A (la app lo necesita para avisar)', (await as(B, `select endpoint from push_subs where endpoint='${SUB_A}'`)).length === 1);
const delB = await as(B, `delete from push_subs where endpoint='${SUB_A}' returning endpoint`);
ok('B NO puede borrar el teléfono de A', Array.isArray(delB) && delB.length === 0, JSON.stringify(delB));
ok('el teléfono de A sigue ahí', (await q(`select 1 from push_subs where endpoint='${SUB_A}'`)).length === 1);
ok('B NO puede cambiar el teléfono de A', (await as(B, `update push_subs set p256dh='x' where endpoint='${SUB_A}' returning endpoint`)).length === 0);
const sB = `https://fcm.googleapis.com/fcm/send/schema12-b`;
await as(B, `insert into push_subs(endpoint,p256dh,auth) values ('${sB}','p','a')`);
ok('B registra su propio teléfono', (await q(`select 1 from push_subs where endpoint='${sB}'`)).length === 1);
const delOwn = await as(B, `delete from push_subs where endpoint='${sB}' returning endpoint`);
ok('B sí puede borrar el suyo', delOwn.length === 1);
const delA = await as(A, `delete from push_subs where endpoint='${SUB_A}' returning endpoint`);
ok('A sí puede borrar el suyo', delA.length === 1);
ok('C (sin pareja) no ve nada', (await as(C, `select endpoint from push_subs`)).length === 0);

// ---------- Topes de filas nuevos ----------
const caps = await q(`select c.relname t from pg_trigger g join pg_class c on c.oid=g.tgrelid where g.tgname='cap_rows' and c.relname in ('answers','quiz_a','quiz_guess','wish_bought') order by 1`);
ok('answers, quiz_a, quiz_guess y wish_bought tienen tope', Array.isArray(caps) && caps.length === 4, JSON.stringify(caps));
const ans = await as(A, `insert into answers(qday,answer) values (${T},'hola') returning qday`);
ok('A sigue pudiendo responder la pregunta del día', Array.isArray(ans) && ans.length === 1, JSON.stringify(ans));
ok('B no puede responder en nombre de A', (await as(B, `insert into answers(user_id,qday,answer) values ('${A}',${T}-1,'x') returning qday`)).error !== undefined);

// ---------- Repetir schema12 no rompe nada ----------
await db.exec(sql('schema12'));
ok('schema12 se puede repetir', true);
ok('tras repetir, B sigue sin borrar lo de A', (await as(B, `delete from push_subs where endpoint='${SUB_A}' returning endpoint`)).length === 0);
const capsAgain = await q(`select count(*)::int n from pg_trigger where tgname='cap_rows' and tgrelid in ('answers'::regclass,'quiz_a'::regclass,'quiz_guess'::regclass,'wish_bought'::regclass)`);
ok('tras repetir no hay topes duplicados', capsAgain[0].n === 4, JSON.stringify(capsAgain));

console.log(fails ? `${fails} FALLAS` : 'TODO BIEN');
process.exit(fails ? 1 : 0);
