// schema15 en pglite (RLS real): node pruebas/sqltest15.mjs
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

const base = ['schema', 'schema2', 'schema3', 'schema4', 'schema5', 'schema6', 'schema7', 'schema8', 'schema9', 'schema10', 'schema11', 'schema12', 'schema13', 'schema14'];
const { db, q, as, cid } = await fresh([...base, 'schema15']);

// Otra pareja (C)
await as(C, `select public.create_couple('C','2024-01-01') c`);
const cidC = (await q(`select couple_id c from members where user_id='${C}'`))[0].c;

// Ella tiene Compartir activo, pero aún sin "Permitir que anote".
await q(`insert into cycle_settings(user_id,couple_id,share,partner_log) values ('${A}','${cid}',true,false)`);

// 1. Ella agrega su método (visible false por defecto)
const m1 = await as(A, `insert into contraception(about,method,since) values ('${A}','diu_cobre',${T}-200) returning id, visible`);
ok('ella agrega su método', !isErr(m1) && m1.length === 1, JSON.stringify(m1));
const mid = m1[0].id;
ok('por defecto visible = false', m1[0].visible === false);
ok('added_by se fuerza a quien inserta', (await q(`select added_by a from contraception where id=${mid}`))[0].a === A);
ok('created_at lo pone el servidor', (await q(`select created_at > now() - interval '1 day' ok from contraception where id=${mid}`))[0].ok);

// 2. Él no lo ve si no es visible; lo ve si lo es
ok('él NO ve el método de ella si no es visible', (await as(B, `select id from contraception where id=${mid}`)).length === 0);
await as(A, `update contraception set visible=true where id=${mid}`);
ok('él SÍ lo ve cuando ella lo hace visible', (await as(B, `select id from contraception where id=${mid}`)).length === 1);
await as(A, `update contraception set visible=false where id=${mid}`);

// 3. Él no puede anotar uno de ella si no hay partner_log
const sinLog = await as(B, `insert into contraception(about,method) values ('${A}','condon') returning id`);
ok('él NO puede anotar en el ciclo de ella sin partner_log', isErr(sinLog) || sinLog.length === 0, JSON.stringify(sinLog));

// 4. Con partner_log sí puede; queda visible=false y added_by = él
await q(`update cycle_settings set partner_log=true where user_id='${A}'`);
const bAdd = await as(B, `insert into contraception(about,method,visible,since) values ('${A}','condon',true,${T}-3) returning id`);
ok('él SÍ puede anotar con partner_log', !isErr(bAdd) && bAdd.length === 1, JSON.stringify(bAdd));
const bid = bAdd[0].id;
const fB = (await q(`select visible, added_by from contraception where id=${bid}`))[0];
ok('lo que anota la pareja queda visible=false aunque lo pida true', fB.visible === false, JSON.stringify(fB));
ok('added_by es él', fB.added_by === B, JSON.stringify(fB));

// 5. Él no puede volverlo visible ni cambiar el método
await as(B, `update contraception set visible=true, method='otro' where id=${bid}`);
const fB2 = (await q(`select visible, method from contraception where id=${bid}`))[0];
ok('él NO puede volver visible lo que anotó', fB2.visible === false, JSON.stringify(fB2));
ok('él NO puede cambiar el método', fB2.method === 'condon', JSON.stringify(fB2));
ok('él NO ve el método visible de ella no visible (sigue sin verlo)', (await as(B, `select id from contraception where id=${mid}`)).length === 0);

// 6. Él puede poner until a lo que él anotó
await as(B, `update contraception set until=${T}-1 where id=${bid}`);
ok('él SÍ puede poner until en lo que él anotó', (await q(`select until is not null ok from contraception where id=${bid}`))[0].ok);
ok('la nota la puede editar él', !isErr(await as(B, `update contraception set note='probamos' where id=${bid} returning id`)));

// 7. Ella puede hacer visible lo que anotó él, y puede cambiar about/added_by? no
await as(A, `update contraception set visible=true where id=${bid}`);
ok('ella puede hacer visible lo que anotó él', (await as(B, `select id from contraception where id=${bid}`)).length === 1);
await as(A, `update contraception set about='${B}', added_by='${B}' where id=${bid}`);
const fB3 = (await q(`select about, added_by from contraception where id=${bid}`))[0];
ok('nadie puede cambiar about ni added_by', fB3.about === A && fB3.added_by === B, JSON.stringify(fB3));

// 8. Él no puede borrar lo de ella (no es suyo) ni editar until de lo de ella
ok('él NO borra el método de ella', (await as(B, `delete from contraception where id=${mid} returning id`)).length === 0);
await as(B, `update contraception set until=${T} where id=${mid}`);
ok('él NO cambia until de lo de ella', (await q(`select until from contraception where id=${mid}`))[0].until === null);

// 9. Él puede borrar lo que él anotó
ok('él borra lo que él anotó', (await as(B, `delete from contraception where id=${bid} returning id`)).length === 1);

// 9b. Si ella corrige algo que anotó él, pasa a ser suyo; sin permiso, él ya no toca lo que anotó.
const c1 = (await as(B, `insert into contraception(about,method) values ('${A}','condon') returning id`))[0].id;
await as(A, `update contraception set note='solo mío' where id=${c1}`);
ok('lo que ella corrige deja de verlo él', (await as(B, `select id from contraception where id=${c1}`)).length === 0);
const c2 = (await as(B, `insert into contraception(about,method) values ('${A}','condon') returning id`))[0].id;
await q(`update cycle_settings set partner_log=false where user_id='${A}'`);
ok('sin permiso él no edita lo que anotó', (await as(B, `update contraception set note='x' where id=${c2} returning id`)).length === 0);
ok('sin permiso él no borra lo que anotó', (await as(B, `delete from contraception where id=${c2} returning id`)).length === 0);
await q(`update cycle_settings set partner_log=true where user_id='${A}'`);
await q(`delete from contraception where id in (${c1}, ${c2})`);

// 10. Otra pareja (C): no ve ni inserta nada
ok('C no ve nada de la pareja', (await as(C, `select id from contraception`)).length === 0);
ok('C no puede anotar en nombre de A', isErr(await as(C, `insert into contraception(about,method) values ('${A}','condon')`)));
ok('C no puede anotar con couple_id ajeno', isErr(await as(C, `insert into contraception(couple_id,about,method) values ('${cid}','${C}','condon')`)));
ok('C no borra nada de la otra pareja', (await as(C, `delete from contraception where id=${mid} returning id`)).length === 0);
ok('la pareja de A no ve nada de C', (await as(A, `select id from contraception where couple_id='${cidC}'`)).length === 0);

// 11. Nadie de otra pareja puede ser "about" (incluso ella anotando para C)
ok('ella no puede anotar para alguien de otra pareja', isErr(await as(A, `insert into contraception(about,method) values ('${C}','condon')`)));

// 12. Fechas fuera de rango
ok('since 1990 rechazado', isErr(await as(A, `insert into contraception(about,method,since) values ('${A}','condon',date '1990-01-01')`)));
ok('since en 3 días rechazado', isErr(await as(A, `insert into contraception(about,method,since) values ('${A}','condon',${T}+3)`)));
ok('since de mañana sí', !isErr(await as(A, `insert into contraception(about,method,since) values ('${A}','condon',${T}+1) returning id`)));
ok('until 1990 rechazado (update)', isErr(await as(A, `update contraception set until=date '1990-01-01' where id=${mid}`)));
ok('until en 3 días rechazado', isErr(await as(A, `update contraception set until=${T}+3 where id=${mid}`)));
ok('until antes de since rechazado', isErr(await as(A, `update contraception set since=${T}-10, until=${T}-20 where id=${mid}`)));
ok('nota de más de 200 rechazada', isErr(await as(A, `insert into contraception(about,method,note) values ('${A}','condon','${'x'.repeat(201)}')`)));
ok('método inválido rechazado', isErr(await as(A, `insert into contraception(about,method) values ('${A}','magia')`)));

// 13. Tope de 200 por pareja
await db.exec(`do $$ declare n int; begin
  select count(*) into n from public.contraception where couple_id='${cid}';
  for i in n+1..200 loop
    insert into public.contraception(couple_id,about,method) values ('${cid}','${A}','ninguno');
  end loop;
end $$;`);
const nCap = (await q(`select count(*)::int n from contraception where couple_id='${cid}'`))[0].n;
ok('hay 200 filas', nCap === 200, String(nCap));
ok('la 201 es rechazada por el tope', isErr(await as(A, `insert into contraception(about,method) values ('${A}','condon')`)));

// 14. Realtime y RLS activos
const pub = await q(`select tablename from pg_publication_tables where pubname='supabase_realtime' and tablename='contraception'`);
ok('contraception está en supabase_realtime', pub.length === 1);
const rls = await q(`select relrowsecurity r from pg_class where relname='contraception'`);
ok('RLS activo', rls[0].r === true);
const anonSel = await q(`select has_table_privilege('anon','public.contraception','select') p`);
ok('anon no tiene permisos sobre contraception', anonSel[0].p === false);

// 15. Idempotencia
await db.exec(sql('schema15'));
await q(`delete from contraception where id in (select id from contraception where couple_id='${cid}' limit 1)`);
ok('schema15 se puede repetir', true);
ok('tras repetir, ella sigue pudiendo anotar', !isErr(await as(A, `insert into contraception(about,method) values ('${A}','condon') returning id`)));

console.log(fails ? `${fails} FALLAS` : 'TODO BIEN');
process.exit(fails ? 1 : 0);
