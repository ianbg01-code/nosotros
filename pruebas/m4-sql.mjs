// schema11 en pglite: node pruebas/m4-sql.mjs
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
const sub = (u, cid, n) => `insert into push_subs(endpoint,user_id,couple_id,p256dh,auth) values ('https://fcm.googleapis.com/fcm/send/${n}','${u}','${cid}','p','a')`;
const T = `(now() at time zone 'America/Monterrey')::date`;

// ---------- Como está hoy en producción: hasta schema5 ----------
{
  console.log('# hasta schema5 + schema11');
  const { db, q, as, code, cid } = await fresh(['schema', 'schema2', 'schema3', 'schema4', 'schema5']);
  await db.exec(sql('schema11')); await db.exec(sql('schema11'));
  ok('schema11 se puede repetir', true);

  ok('dirección desconocida se rechaza', !!(await as(A, `insert into push_subs(endpoint,p256dh,auth) values ('https://malo.example.com/x','p','a')`)).error);
  ok('http se rechaza', !!(await as(A, `insert into push_subs(endpoint,p256dh,auth) values ('http://fcm.googleapis.com/x','p','a')`)).error);
  ok('dominio parecido se rechaza', !!(await as(A, `insert into push_subs(endpoint,p256dh,auth) values ('https://fcm.googleapis.com.malo.com/x','p','a')`)).error);
  for (const h of ['fcm.googleapis.com', 'web.push.apple.com', 'updates.push.services.mozilla.com', 'wns2-by3p.notify.windows.com'])
    ok('se acepta ' + h, !(await as(A, `insert into push_subs(endpoint,p256dh,auth) values ('https://${h}/x','p','a')`)).error);
  await as(A, 'delete from push_subs');

  for (let i = 1; i <= 8; i++) await as(A, sub(A, cid, 'a' + i));
  await as(B, sub(B, cid, 'b1'));
  const left = await q(`select endpoint from push_subs where user_id='${A}' order by endpoint`);
  ok('quedan 5 registros por persona', left.length === 5 && left[0].endpoint.endsWith('a4'), JSON.stringify(left));
  ok('la pareja no pierde el suyo', (await q(`select 1 from push_subs where user_id='${B}'`)).length === 1);
  const up = await as(A, sub(A, cid, 'a4') + ` on conflict (endpoint) do update set p256dh='p2' returning endpoint`);
  ok('volver a activar con 5 filas no falla', !up.error, up.error);
  await as(A, sub(A, cid, 'a9'));
  ok('el recién renovado no se borra', (await q(`select 1 from push_subs where endpoint like '%/a4'`)).length === 1);

  let last;
  for (let i = 0; i < 16; i++) last = await as(A, 'select notify_allow() ok');
  ok('límite por minuto', last[0].ok === false, JSON.stringify(last));
  ok('límite es por persona', (await as(B, 'select notify_allow() ok'))[0].ok === true);
  ok('anon no llama notify_allow', !!(await as('', 'select notify_allow()', 'anon')).error);
  ok('nadie lee notify_hits', !!(await as(A, 'select * from notify_hits')).error);

  for (const f of ['create_couple(\'x\',null)', 'streak()', 'sealed_letters()', 'my_couple()', 'cycle_shared(null)'])
    ok('anon sin acceso a ' + f.split('(')[0], /permission denied/.test((await as('', `select public.${f}`, 'anon')).error || ''));
  ok('con sesión sigue funcionando', !(await as(A, 'select public.streak()')).error && !(await as(A, 'select * from public.sealed_letters()')).error);
  ok('due_reminders solo servidor', !!(await as(A, 'select * from due_reminders()')).error && !!(await as(A, 'select * from notify_due()')).error);
  ok('reminder_release solo servidor', !!(await as(A, `select reminder_release('x','{}')`)).error);
  ok('tercera persona no entra', /completa/.test((await as(C, `select join_couple('${code}','C')`)).error || ''));
  ok('trigger: tope de 2 aun insertando directo', /completa/.test((await q(`insert into members(user_id,couple_id,name) values ('${C}','${cid}','C')`)).error || ''));
  await as(A, `update couples set code='HACK', start_date='2024-02-02'`);
  const c = (await q('select code, start_date::text d from couples'))[0];
  ok('el código no cambia, la fecha sí', c.code === code && c.d === '2024-02-02', JSON.stringify(c));

  // Recordatorios
  await db.exec(`insert into events(couple_id,user_id,name,date,yearly) values ('${cid}','${A}','Cena',${T},false)`);
  await db.exec(`insert into cycle_days(user_id,couple_id,start_date) values ('${A}','${cid}',${T}-26)`);
  let due = await as('', 'select * from notify_due()', 'service_role');
  ok('salen fecha y ciclo', due.some(r => r.body === 'Hoy: Cena 🎉') && due.some(r => r.tag.startsWith('ciclo-')), JSON.stringify(due).slice(0, 300));
  ok('el texto viejo del ciclo se cambia', due.every(r => !/ciclo 🌸|periodo/i.test(r.body)) && due.some(r => r.body === 'Revisa tu calendario en estos días 🌸'));
  ok('no se repite', (await q('select * from notify_due()')).length === 0);

  const ev = due.filter(r => r.body === 'Hoy: Cena 🎉'), tag = ev[0].tag;
  const eps = a => `array[${a.map(r => `'${r.endpoint}'`)}]::text[]`;
  ok('no se desmarca si a alguien le llegó', (await q(`select reminder_release('${tag}', ${eps(ev.slice(1))}, ${eps(ev.slice(0, 1))}) n`))[0].n === 0);
  ok('se desmarca si no le llegó a nadie', (await q(`select reminder_release('${tag}', ${eps(ev)}) n`))[0].n === 1);
  ok('se reintenta en la siguiente corrida', (await q('select * from notify_due()')).some(r => r.tag === tag));
  const cyc = due.find(r => r.tag.startsWith('ciclo-'));
  ok('también desmarca avisos del ciclo', (await q(`select reminder_release('${cyc.tag}', ${eps([cyc])}) n`))[0].n === 1);

  await db.exec(`insert into reminders_sent values ('${cid}','viejo',${T}-90)`);
  await q('select * from notify_due()');
  ok('limpia marcas viejas', (await q(`select 1 from reminders_sent where key='viejo'`)).length === 0);

  // Repetir schemas viejos ya no apaga nada
  await db.exec(sql('schema2'));
  await db.exec('delete from reminders_sent');
  due = await q('select * from notify_due()');
  ok('tras repetir schema2 sigue saliendo el ciclo', due.some(r => r.tag.startsWith('ciclo-')) && due.some(r => r.body === 'Hoy: Cena 🎉'));
  await db.exec(sql('schema5')); await db.exec(sql('schema11'));
  await db.exec('delete from reminders_sent');
  ok('schema5 y schema11 otra vez: due_reminders completo', (await q('select * from due_reminders()')).some(r => r.tag.startsWith('ciclo-')));
}

// ---------- Con todo: schema6 a schema10 ----------
{
  console.log('# schema1 a 11');
  const all = ['schema', 'schema2', 'schema3', 'schema4', 'schema5', 'schema6', 'schema7', 'schema8', 'schema9', 'schema10'];
  const { db, q, as, cid } = await fresh(all);
  await db.exec(sql('schema11')); await db.exec(sql('schema11'));
  await as(A, sub(A, cid, 'a')); await as(B, sub(B, cid, 'b'));
  const run = async () => { await db.exec(`delete from reminders_sent`); return q('select * from notify_due()'); };
  const rut = r => r.filter(x => x.tag.startsWith('rec-rut-'));

  await db.exec(`insert into routine_items(couple_id,user_id,label,slot) values ('${cid}','${A}','dientes','noche')`);
  ok('solo pasos de noche: sin aviso', rut(await run()).length === 0);
  await db.exec(`insert into routine_items(couple_id,user_id,label,slot) values ('${cid}','${A}','agua','manana')`);
  ok('paso de mañana nuevo: aviso a los dos', rut(await run()).length === 2);
  ok('A lo apaga', !(await as(A, `insert into reminder_prefs(routine_daily) values (false)`)).error);
  let r = rut(await run());
  ok('apagado: solo B', r.length === 1 && r[0].endpoint.endsWith('/b'), JSON.stringify(r));
  await db.exec(`update routine_items set created_at = now() - interval '60 days'`);
  ok('rutina abandonada: ya no insiste', rut(await run()).length === 0);

  await db.exec(`insert into traditions(couple_id,user_id,title,month,day) values ('${cid}','${A}','Café',extract(month from ${T}),extract(day from ${T}))`);
  ok('tradición incluida', (await run()).some(x => x.body === 'Hoy: Café 🎉'));
  // Una parte rota no tumba las demás
  await db.exec('alter table traditions rename to traditions_x');
  await db.exec(`insert into events(couple_id,user_id,name,date,yearly) values ('${cid}','${A}','Cena',${T},false)`);
  const res = await run();
  ok('si una parte falla, las demás salen', !res.error && res.some(x => x.body === 'Hoy: Cena 🎉'), res.error);
  await db.exec('alter table traditions_x rename to traditions');
  await db.exec(sql('schema8'));
  ok('tras repetir schema8 sigue saliendo todo', (await run()).some(x => x.body === 'Hoy: Café 🎉'));
  ok('tradition_reminders sigue cerrada', !!(await as(A, 'select * from tradition_reminders()')).error);
}
console.log(fails ? `${fails} FALLAS` : 'TODO BIEN');
process.exit(fails ? 1 : 0);
