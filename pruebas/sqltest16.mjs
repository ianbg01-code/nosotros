// schema16 en pglite (RLS real): node pruebas/sqltest16.mjs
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
const isErr = r => r && r.error !== undefined;

const base = ['schema', 'schema2', 'schema3', 'schema4', 'schema5', 'schema6', 'schema7', 'schema8', 'schema9', 'schema10', 'schema11', 'schema12', 'schema13', 'schema14', 'schema15'];
const { db, q, as, cid } = await fresh(base);

// Ella tiene Compartir y "Permitir que anote" activos.
await q(`insert into cycle_settings(user_id,couple_id,share,partner_log) values ('${A}','${cid}',true,true)`);


const pub = async () => (await q(`select tablename t from pg_publication_tables where pubname='supabase_realtime'`)).map(r => r.t);
const nuevo = async () => (await as(B, `insert into contraception(about,method,since) values ('${A}','combinada',${T}-50) returning id`))[0].id;
const ve = async id => (await as(B, `select id from contraception where id=${id}`)).length === 1;

// Antes de schema16: se confirman las dos fallas.
ok('antes: routine_checks va en vivo', (await pub()).includes('routine_checks'));
const v = await nuevo();
await as(A, `update contraception set until=${T} where id=${v}`);
ok('antes: él seguía viendo el fin que puso ella', await ve(v));

const antes = await pub();
for (const n of [1, 2]) {
  await db.exec(sql('schema16'));
  const ahora = await pub();
  ok(`(${n}) solo routine_checks sale del "en vivo"`, antes.filter(t => !ahora.includes(t)).join() === 'routine_checks' && ahora.length === antes.length - 1);
}

const m = await nuevo();
ok('él ve lo que anotó', await ve(m));
await as(B, `update contraception set until=${T}-1 where id=${m}`);
ok('él puede poner fin a lo que anotó y lo sigue viendo', await ve(m));
await as(A, `update contraception set until=${T} where id=${m}`);
ok('si ella cambia el fin, él ya no lo ve', !(await ve(m)));
ok('ella sí lo ve, a su nombre', (await as(A, `select added_by a from contraception where id=${m}`))[0].a === A);
await as(A, `update contraception set visible=true where id=${m}`);
ok('si ella lo hace visible, él lo ve', await ve(m));
ok('la función sigue cerrada', isErr(await as(B, `select public.contraception_guard()`)));
ok('él sabe cuántos pasos de rutina, no cuáles', !isErr(await as(B, `select * from public.routine_partner(${T})`)));

console.log(fails ? `\n${fails} FALLAS` : '\nTODO BIEN');
process.exit(fails ? 1 : 0);
