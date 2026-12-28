// La función "notify" con Supabase y web-push simulados (Node 22.6+): node pruebas/m4-notify.mjs
import fs from 'fs';
import os from 'os';
import path from 'path';
import { stripTypeScriptTypes } from 'node:module';

let fails = 0;
const ok = (label, cond, extra = '') => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : ' ' + extra)); if (!cond) fails++; };

const env = { VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv', CRON_SECRET: 's3creto', SUPABASE_URL: 'http://x', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'srv' };
let handler;
globalThis.Deno = { env: { get: k => env[k] }, serve: h => { handler = h; } };
console.error = () => {};

const M = globalThis.M = {};
const reset = () => Object.assign(M, { sent: [], deleted: [], rpcs: [], subs: [], rows: [], allow: true, noNotifyDue: false, rpcError: null, allowError: null, myName: 'Ana', badKeys: false, status: {}, subject: '' });
M.push = {
  setVapidDetails: s => { if (M.badKeys) throw new Error('bad'); M.subject = s; },
  sendNotification: async (s, payload, opts) => {
    const code = (M.status[s.endpoint] || []).shift();
    M.sent.push({ endpoint: s.endpoint, payload: JSON.parse(payload), opts });
    if (code) throw Object.assign(new Error('x'), { statusCode: code === 'net' ? undefined : code, body: 'b' });
  },
};
M.client = () => {
  const table = name => {
    const b = {
      select: () => b, neq: () => b, order: () => b, delete: () => { b.del = true; return b; },
      eq: (col, v) => { if (b.del) { M.deleted.push(v); return Promise.resolve({}); } return b; },
      limit: async () => ({ data: M.subs }),
      maybeSingle: async () => ({ data: { name: M.myName } }),
    };
    return b;
  };
  return {
    auth: { getUser: async t => ({ data: { user: t === 'bueno' ? { id: 'u' } : null } }) },
    from: table,
    rpc: async (fn, args) => {
      M.rpcs.push([fn, args]);
      if (fn === 'notify_allow') return M.allowError ? { error: M.allowError } : { data: M.allow };
      if (fn === 'notify_due' && M.noNotifyDue) return { error: { code: 'PGRST202', message: 'no existe' } };
      if (fn === 'reminder_release') return {};
      return M.rpcError ? { error: { message: M.rpcError } } : { data: M.rows };
    },
  };
};

let src = fs.readFileSync(new URL('../supabase/functions/notify/index.ts', import.meta.url), 'utf8')
  .replace('import { createClient } from "npm:@supabase/supabase-js@2";', 'const createClient = () => (globalThis as any).M.client();')
  .replace('import webpush from "npm:web-push@3.6.7";', 'const webpush = (globalThis as any).M.push;');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm4-'));
fs.writeFileSync(path.join(dir, 'notify.mjs'), stripTypeScriptTypes(src));
reset();
await import(path.join(dir, 'notify.mjs'));

const call = async (opts = {}) => {
  const res = await handler(new Request('http://f/notify', { method: opts.method || 'POST', headers: opts.headers || { Authorization: 'Bearer bueno' }, body: opts.method === 'GET' ? undefined : opts.raw ?? JSON.stringify(opts.body ?? { body: 'Hola' }) }));
  return { status: res.status, cors: res.headers.get('Access-Control-Allow-Origin'), data: await res.json().catch(() => null) };
};
const cron = () => call({ headers: { 'x-cron-secret': 's3creto' } });
const S = n => ({ endpoint: 'https://web.push.apple.com/' + n, p256dh: 'p', auth: 'a' });

ok('GET da la llave pública', (await call({ method: 'GET' })).data.publicKey === 'pub');
ok('sin sesión: 401', (await call({ headers: {} })).status === 401);
ok('secreto malo: 401', (await call({ headers: { 'x-cron-secret': 'no' } })).status === 401);
ok('cuerpo "null" no truena', (await call({ raw: 'null' })).status === 400);

reset(); M.subs = [S(1), S(2), S(3), { endpoint: 'https://malo.example.com/x', p256dh: 'p', auth: 'a' }];
M.status[S(2).endpoint] = [410]; M.status[S(3).endpoint] = [503];
let r = await call({ body: { body: '💗'.repeat(200), tag: 'ping-<x>' }, headers: { Authorization: 'Bearer bueno', origin: 'https://otro.example' } });
ok('cuenta enviados y teléfonos', r.data.sent === 2 && r.data.total === 3, JSON.stringify(r));
ok('410 se borra', M.deleted.join() === S(2).endpoint);
ok('503 se reintenta una vez', M.sent.filter(x => x.endpoint === S(3).endpoint).length === 2);
ok('no se envía a dominios ajenos', !M.sent.some(x => x.endpoint.includes('malo')));
ok('texto cortado sin partir emojis', M.sent[0].payload.body === '💗'.repeat(140));
ok('tag limpio', M.sent[0].payload.tag === 'ping-x');
ok('TTL 24 h', M.sent[0].opts.TTL === 86400);
ok('remitente fijo, no el Origin', M.subject === 'https://ianbg01-code.github.io/nosotros/');

reset(); M.subs = [S(1)]; M.status[S(1).endpoint] = [403];
r = await call();
ok('403 no se reintenta ni se borra', M.sent.length === 1 && !M.deleted.length && r.data.sent === 0 && r.data.total === 1);
reset();
ok('sin teléfonos: total 0', (await call()).data.total === 0);
reset(); M.allow = false; M.subs = [S(1)];
ok('límite: 429 y no envía', (await call()).status === 429 && !M.sent.length);
reset(); M.allow = null; M.subs = [S(1)];
ok('sin schema11 (notify_allow no existe) sí envía', (await call()).data.sent === 1);

reset(); M.badKeys = true;
r = await call();
ok('llaves malas: 500 con CORS', r.status === 500 && r.cors === '*');
r = await cron();
ok('llaves malas en cron: no pide avisos (no los marca)', r.status === 500 && !M.rpcs.some(x => x[0] === 'notify_due'));

reset();
const row = (n, tag) => ({ ...S(n), title: 'Nosotros', body: 'x', tag });
M.rows = [row(1, 'rec-ev1'), row(2, 'rec-ev1'), row(3, 'rec-ev2'), row(4, 'rec-ev3')];
M.status[S(2).endpoint] = [500, 500]; M.status[S(3).endpoint] = ['net', 'net']; M.status[S(4).endpoint] = [404];
r = await cron();
const rel = M.rpcs.filter(x => x[0] === 'reminder_release').map(x => x[1]);
ok('cron cuenta enviados y fallos', r.status === 200 && r.data.sent === 1 && r.data.failed === 2, JSON.stringify(r));
ok('desmarca solo lo que falló', rel.length === 2 && rel.find(a => a.p_tag === 'rec-ev1').p_ok[0] === S(1).endpoint && rel.find(a => a.p_tag === 'rec-ev2').p_failed[0] === S(3).endpoint, JSON.stringify(rel));
ok('404 se borra en cron', M.deleted.join() === S(4).endpoint);
ok('TTL del cron: entre 1 h y 24 h', M.sent[0].opts.TTL >= 3600 && M.sent[0].opts.TTL <= 86400);

reset(); M.noNotifyDue = true; M.rows = [row(1, 'rec-ev1')];
ok('sin schema11 usa due_reminders', (await cron()).data.sent === 1 && M.rpcs.some(x => x[0] === 'due_reminders'));
reset(); M.rpcError = 'se cayó';
ok('error de la base: 500, no 200', (await cron()).status === 500);

// Cuerpo que no es texto: se rechaza, no se convierte en "[object Object]".
reset(); M.subs = [S(1)];
ok('cuerpo que no es texto → 400, no se manda', (await call({ body: { body: { x: 1 }, tag: 't' } })).status === 400 && M.sent.length === 0);
ok('cuerpo número → 400', (await call({ body: { body: 123, tag: 't' } })).status === 400);
// Límite que falla por error real: no se manda; sin schema11 (función inexistente) sí.
reset(); M.subs = [S(1)]; M.allowError = { code: 'XX000', message: 'caída' };
const lim = await call({ body: { body: 'hola', tag: 'ping' } });
ok('límite que falla → 503 y no manda', lim.status === 503 && M.sent.length === 0, JSON.stringify(lim));
reset(); M.subs = [S(1)]; M.allowError = { code: 'PGRST202', message: 'no existe' };
ok('límite inexistente (sin schema11) → sí manda', (await call({ body: { body: 'hola', tag: 'ping' } })).status === 200 && M.sent.length === 1);
// Título: si el nombre viene vacío, "Nosotros" (no un título vacío).
reset(); M.subs = [S(1)]; M.myName = '';
await call({ body: { body: 'hola', tag: 'ping' } });
ok('nombre vacío → título Nosotros', M.sent[0] && M.sent[0].payload.title === 'Nosotros', JSON.stringify(M.sent[0]?.payload));

fs.rmSync(dir, { recursive: true });
console.log(fails ? `${fails} FALLAS` : 'TODO BIEN');
process.exit(fails ? 1 : 0);
