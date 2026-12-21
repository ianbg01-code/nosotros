// Cuidado (2): más funciones de pareja. Cada una se registra en FEATURES y crea su hoja y su fila del menú.
// Si falta su tabla en la base (schema6.sql sin correr), la hoja avisa y el resto de la app sigue igual.
import { TIME_ZONE } from './config.js';
import { RETOS, PARES } from './ideas.js';

let C, sb, S, $, el;
export const TITLES = {};
export const FEATURES = [];
export const MISSING = 'Falta correr schema6.sql en Supabase.';
const ME = () => S.user.id;
const THEM = () => { const p = C.partner(); return p ? p.user_id : null; };
const fail = e => C.toast(C.errText(e));
const needs = e => /check constraint|kind_check|does not exist|schema cache|Could not find/i.test((e && e.message) || '') ? C.toast(MISSING) : fail(e);
const money = n => (+n).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
const dstr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
const nice = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
const insertRow = (table, row) => sb.from(table).insert({ couple_id: S.me.couple_id, user_id: ME(), ...row });

// Lunes de esta semana en America/Monterrey (clave de la semana).
export function weekKey() {
  const t = today(), d = new Date(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10));
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return dstr(d);
}
// Envuelve una hoja: si no hay datos muestra el aviso; con quiet no muestra aviso (Inicio).
export function gate(body, quiet) {
  const miss = el('p', 'hint', MISSING), inner = el('div');
  miss.hidden = true; body.append(miss, inner);
  inner.gate = ok => { miss.hidden = ok || !!quiet; inner.hidden = !ok; };
  return inner;
}
function home() {
  let h = $('cuidadoHome');
  if (!h) { h = el('div'); h.id = 'cuidadoHome'; h.className = 'cdoHome'; $('moods').after(h); }
  const d = el('div'); h.append(d); return d;
}
function sheetFeature(f) {
  const panel = el('div', 'panel'), body = el('div'); panel.id = 'p-' + f.id; panel.append(body);
  $('p-cycle').before(panel);
  TITLES[f.id] = f.title; C.TITLES[f.id] = f.title;
  const b = el('button'); b.type = 'button'; b.dataset.open = f.id;
  b.innerHTML = '<svg aria-hidden="true"><use href="#' + f.icon + '"/></svg><span></span><svg class="chev" aria-hidden="true"><use href="#i-chev"/></svg>';
  b.querySelector('span').textContent = f.title;
  document.querySelector('#v-more nav.menu [data-open=phrases]').before(b);
  return body;
}
const ul = (...c) => { const u = el('ul', 'list'); u.append(...c); return u; };
const li = (...c) => { const l = el('li'); l.append(...c); return l; };
const xBtn = (label, fn) => { const b = el('button'); b.type = 'button'; b.innerHTML = C.X_ICON; b.setAttribute('aria-label', label); b.onclick = fn; return b; };
const sub = t => el('h3', 'sub', t);
function formRow(ph, max, btn, onSubmit) {
  const f = el('form', 'row'), i = el('input'); i.type = 'text'; i.maxLength = max; i.placeholder = ph; i.setAttribute('aria-label', ph); i.required = true;
  const b = el('button', 'primary small', btn); b.type = 'submit';
  f.append(i, b);
  f.onsubmit = async e => { e.preventDefault(); const v = i.value.trim(); if (!v) return; await C.busy(b, async () => { if (await onSubmit(v)) { i.value = ''; C.refreshSoon(); } }); };
  return f;
}

export function setup(ctx) {
  C = ctx; ({ sb, S, $, el } = ctx);
  for (const f of FEATURES) {
    const root = f.mount ? f.mount() : sheetFeature(f);
    f.inner = gate(root, !!f.quiet);
    f.build(f.inner);
  }
}
export async function load() {
  await Promise.all(FEATURES.map(async f => { try { f.s = await f.load(); } catch { f.s = null; } }));
}
export function render() {
  if (!S.members.length) return;
  for (const f of FEATURES) { f.inner.gate(!!f.s); if (f.s) f.render(f.s); }
}

// ---------- Frasco de gratitud ----------
FEATURES.push((() => {
  let list, jar, pick, form, inp, btn;
  return {
    id: 'frasco', title: 'Frasco de gratitud', icon: 'i-heart', tables: ['thanks'],
    async load() {
      const r = await sb.from('thanks').select('*').eq('couple_id', S.me.couple_id).order('day', { ascending: false }).limit(300);
      return r.error ? null : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Una línea al día sobre algo que tu pareja hizo y agradeces. Se juntan en un frasco que se puede abrir.'));
      form = el('form'); inp = el('input'); inp.type = 'text'; inp.maxLength = 140; inp.placeholder = 'Hoy agradezco que…'; inp.setAttribute('aria-label', 'Tu gratitud de hoy');
      btn = el('button', 'primary', 'Guardar de hoy'); btn.type = 'submit';
      form.append(inp, btn);
      form.onsubmit = async e => {
        e.preventDefault(); const text = inp.value.trim(); if (!text) return;
        await C.busy(btn, async () => {
          const { error } = await sb.from('thanks').upsert({ couple_id: S.me.couple_id, user_id: ME(), day: today(), text }, { onConflict: 'user_id,day' });
          if (error) needs(error); else { delete inp.dataset.dirty; C.toast('Al frasco 🫙'); C.refreshSoon(); }
        });
      };
      inp.oninput = () => { inp.dataset.dirty = '1'; };
      jar = el('div', 'box'); pick = el('p', 'q center'); list = el('ul', 'list');
      root.append(form, jar, sub('Su frasco'), list);
    },
    render(rows) {
      const mine = rows.find(r => r.user_id === ME() && r.day === today()), them = rows.filter(r => r.user_id === THEM()), pn = (C.partner() || {}).name || 'Tu pareja';
      if (!inp.dataset.dirty && document.activeElement !== inp) inp.value = mine ? mine.text : '';
      btn.textContent = mine ? 'Actualizar la de hoy' : 'Guardar de hoy';
      jar.replaceChildren(el('p', 'hint', pn + ' ha puesto ' + C.plural(them.length, 'papelito', 'papelitos') + ' para ti.'));
      const open = el('button', 'primary ghost', 'Sacar un papelito'); open.type = 'button'; open.disabled = !them.length;
      open.onclick = () => { const r = them[Math.floor(Math.random() * them.length)]; pick.textContent = '“' + r.text + '” · ' + nice(r.day); };
      jar.append(open, pick);
      list.replaceChildren(...(them.slice(0, 30).map(r => { const t = el('div', null, r.text); t.append(el('small', null, nice(r.day))); return li(t); })));
      if (!them.length) list.append(el('li', 'none', 'Aún no hay papelitos de ' + pn + '.'));
    },
  };
})());

// ---------- Semáforo de energía (junto al ánimo, en Inicio) ----------
FEATURES.push((() => {
  const LV = [['alta', '🔋 Con batería'], ['media', '🌗 A medias'], ['baja', '🫥 Necesito espacio']];
  let line, btns = {};
  return {
    id: 'energia', quiet: true, mount: home, tables: [],
    async load() {
      const r = await sb.from('moods').select('user_id,energy').eq('couple_id', S.me.couple_id);
      return r.error ? null : r.data || [];
    },
    build(root) {
      const seg = el('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Tu energía hoy');
      for (const [k, t] of LV) {
        const b = el('button', null, t); b.type = 'button'; btns[k] = b;
        b.onclick = async () => {
          const cur = btns[k].getAttribute('aria-pressed') === 'true';
          const { data, error } = await sb.from('moods').update({ energy: cur ? null : k }).eq('user_id', ME()).select();
          if (error) fail(error); else if (!data || !data.length) C.toast('Primero elige tu ánimo ☝️'); else C.refreshSoon();
        };
        seg.append(b);
      }
      line = el('p', 'hint cdoLine');
      root.append(seg, line);
    },
    render(rows) {
      const mine = (rows.find(r => r.user_id === ME()) || {}).energy, p = C.partner(), theirs = p && (rows.find(r => r.user_id === p.user_id) || {}).energy;
      for (const [k] of LV) { btns[k].setAttribute('aria-pressed', mine === k); btns[k].setAttribute('aria-selected', mine === k); }
      const t = LV.find(x => x[0] === theirs);
      line.textContent = p ? (t ? p.name + ': ' + t[1] : p.name + ' no ha marcado su energía') : '';
    },
  };
})());

// ---------- Dos relojes: la hora de cada quien ----------
FEATURES.push((() => {
  let line, rows = null, saved = false, timer;
  const MYTZ = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return null; } };
  const hhmm = tz => { try { return new Intl.DateTimeFormat('es-MX', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date()); } catch { return null; } };
  const draw = () => {
    if (!rows) return;
    const p = C.partner(), mt = (rows.find(r => r.user_id === ME()) || {}).tz || MYTZ(), pt = p && (rows.find(r => r.user_id === p.user_id) || {}).tz;
    const a = hhmm(mt), b = pt && hhmm(pt);
    line.parentNode.hidden = !(a && b);
    if (a && b) line.textContent = '🕐 Tú ' + a + ' · ' + p.name + ' ' + b;
  };
  return {
    id: 'relojes', quiet: true, mount: home, tables: [],
    async load() {
      const r = await sb.from('members').select('user_id,tz').eq('couple_id', S.me.couple_id);
      if (r.error) return null;
      const tz = MYTZ(), me = r.data.find(m => m.user_id === ME());
      if (!saved && tz && me && me.tz !== tz) { saved = true; const u = await sb.from('members').update({ tz }).eq('user_id', ME()); if (!u.error) me.tz = tz; }
      return r.data;
    },
    build(root) { line = el('p', 'hint cdoLine'); root.append(line); timer = setInterval(draw, 30000); },
    render(r) { rows = r; draw(); },
  };
})());

// ---------- Vibrar al recibir "Pensando en ti" o un abrazo (donde el navegador lo permite; iPhone no) ----------
FEATURES.push((() => {
  let seen = null;
  return {
    id: 'vibra', quiet: true, mount: () => el('div'), tables: [],
    async load() { return true; },
    build() {},
    render() {
      const mine = S.activity.filter(a => a.kind === 'ping' && a.user_id !== ME()), last = mine.reduce((m, a) => a.created_at > m ? a.created_at : m, '');
      if (seen !== null && !document.hidden && mine.some(a => a.created_at > seen && (a.value === 'pienso' || a.value === 'abrazoYa')) && navigator.vibrate) navigator.vibrate([180, 90, 180]);
      seen = last || seen || '';
    },
  };
})());

// ---------- Cuando nos veamos (dentro de la hoja "Próxima vez"): plans con kind 'visita' ----------
FEATURES.push((() => {
  let ulist, hintEl;
  return {
    id: 'visitas', mount: () => { const d = el('div'); $('p-meet').append(d); return d; }, tables: [],
    async load() { return true; },
    build(root) {
      root.append(sub('Cuando nos veamos'), el('p', 'hint', 'Cosas que quieren hacer en cuanto estén juntos.'),
        formRow('Ir por tacos, abrazo largo…', 100, 'Agregar', async title => {
          const { error } = await insertRow('plans', { title, kind: 'visita' });
          if (error) { needs(error); return false; } return true;
        }));
      ulist = el('ul', 'list checks'); root.append(ulist);
    },
    render() {
      const items = S.plans.filter(p => p.kind === 'visita'); items.sort((a, b) => !!a.done_on - !!b.done_on);
      ulist.replaceChildren(...items.map(p => {
        const ck = el('button', 'ck'); ck.type = 'button'; ck.innerHTML = '<svg aria-hidden="true"><use href="#i-check"/></svg>';
        ck.setAttribute('aria-pressed', !!p.done_on); ck.setAttribute('aria-label', (p.done_on ? 'Hecho: ' : 'Marcar: ') + p.title);
        ck.onclick = async () => { const { error } = await sb.from('plans').update({ done_on: p.done_on ? null : today() }).eq('id', p.id); if (error) fail(error); else C.refreshSoon(); };
        const l = li(ck, el('div', 't', p.title), xBtn('Quitar ' + p.title, async () => { const { error } = await sb.from('plans').delete().eq('id', p.id); if (error) fail(error); else C.refreshSoon(); }));
        if (p.done_on) l.className = 'done'; return l;
      }));
      if (!items.length) ulist.append(el('li', 'none', 'Aún no hay nada en la lista.'));
    },
  };
})());

// ---------- Reto de la semana: plans con kind 'reto' (título = lunes de la semana) ----------
FEATURES.push((() => {
  let q, btn, done, count;
  const idx = w => Math.floor(Date.UTC(+w.slice(0, 4), +w.slice(5, 7) - 1, +w.slice(8, 10)) / 6048e5);
  return {
    id: 'reto', title: 'Reto de la semana', icon: 'i-flame', tables: [],
    async load() { return true; },
    build(root) {
      q = el('p', 'q center'); btn = el('button', 'primary', '¡Lo hicimos!'); btn.type = 'button'; done = el('p', 'hint'); count = el('p', 'hint');
      btn.onclick = () => C.busy(btn, async () => {
        const { error } = await insertRow('plans', { title: weekKey(), kind: 'reto', done_on: today() });
        if (error) needs(error); else { C.toast('¡Reto cumplido! 🎉'); C.refreshSoon(); }
      });
      root.append(el('p', 'hint', 'Uno distinto cada semana, para los dos.'), el('div', 'box', null), done, count);
      root.querySelector('.box').append(q, btn);
    },
    render() {
      const w = weekKey(), mine = S.plans.filter(p => p.kind === 'reto'), cur = mine.find(p => p.title === w);
      q.textContent = RETOS[idx(w) % RETOS.length];
      btn.hidden = !!cur; done.textContent = cur ? '✓ Cumplido el ' + nice(cur.done_on || w) + (cur.user_id !== ME() ? ' (lo marcó ' + C.nameOf(cur.user_id) + ')' : '') : '';
      count.textContent = 'Retos cumplidos en total: ' + mine.length;
    },
  };
})());

// ---------- Cápsula del tiempo: una carta que se abre en su próximo aniversario ----------
FEATURES.push((() => {
  let when, ta, btn;
  const target = () => { const o = C.nextOcc(S.couple.start_date, true), t = C.today0(); if (o.getTime() === t.getTime()) o.setFullYear(o.getFullYear() + 1); return o; };
  return {
    id: 'capsula', title: 'Cápsula del tiempo', icon: 'i-letter', tables: [],
    async load() { return true; },
    build(root) {
      when = el('p', 'hint'); ta = el('textarea'); ta.rows = 6; ta.maxLength = 4000; ta.placeholder = 'Para cuando la abramos…'; ta.setAttribute('aria-label', 'Texto de la cápsula');
      btn = el('button', 'primary', 'Guardar cápsula'); btn.type = 'button';
      btn.onclick = () => C.busy(btn, async () => {
        const body = ta.value.trim(), p = C.partner(); if (!body || !p) { C.toast(p ? 'Escribe algo primero' : 'Falta tu pareja'); return; }
        const d = target(), open_at = dstr(d) + 'T09:00:00-06:00';
        const { error } = await insertRow('letters', { to_user: p.user_id, kind: 'carta', title: 'Cápsula del tiempo 🕰️', body, open_at });
        if (error) fail(error); else { ta.value = ''; C.toast('Cápsula guardada 🕰️'); C.refreshSoon(); }
      });
      root.append(when, ta, btn, el('p', 'hint', 'Va a Cartas como una carta cerrada para tu pareja.'));
    },
    render() { when.textContent = 'Se abrirá el ' + C.fmtDay(target()) + ', su próximo aniversario.'; },
  };
})());

export const TABLES = FEATURES.flatMap(f => f.tables || []);
