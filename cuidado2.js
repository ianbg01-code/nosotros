// Cuidado (2): más funciones de pareja. Cada una se registra en FEATURES y crea su hoja y su fila del menú.
// Si falta su tabla en la base (schema6.sql sin correr), la hoja avisa y el resto de la app sigue igual.
import { TIME_ZONE } from './config.js';
import { RETOS, PARES } from './ideas.js';

let C, sb, S, $, el;
export const TITLES = {};
export const FEATURES = [];
export const MISSING = 'Falta correr schema6.sql o schema7.sql en Supabase.';
const ME = () => S.user.id;
const THEM = () => { const p = C.partner(); return p ? p.user_id : null; };
const fail = e => C.toast(C.errText(e));
const needs = e => /check constraint|kind_check|does not exist|schema cache|Could not find|bucket/i.test((e && e.message) || '') ? C.toast(MISSING) : fail(e);
const money = n => (+n).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
const dstr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
const nice = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
const insertRow = (table, row) => sb.from(table).insert({ couple_id: S.me.couple_id, user_id: ME(), ...row });

// Monto: 1500, 1500.50, 1500,50 o 1,500.50. Cualquier otra forma se rechaza.
export const MONEY_HELP = 'Escribe el monto como 1500 o 1500.50';
export function parseMoney(v) {
  const s = String(v).replace(/[$\s]/g, '');
  const n = /^\d+([.,]\d{1,2})?$/.test(s) ? +s.replace(',', '.') : /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s) ? +s.replace(/,/g, '') : null;
  return n > 0 ? n : null;
}
// Lunes de esta semana en America/Monterrey (clave de la semana).
export function weekKey() {
  const t = today(), d = new Date(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10));
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return dstr(d);
}
// Envuelve una hoja: si no hay datos muestra el aviso; con quiet no muestra aviso (Inicio).
export function gate(body, quiet) {
  const miss = el('p', 'hint notice', MISSING), inner = el('div');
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
  // Grupo del menú de Más y fila antes de la cual va (sin fila ancla: al final del grupo).
  const [grupo, antes] = LUGAR[f.id] || LUGAR_DEFAULT;
  const nav = document.querySelector('#v-more nav.menu[data-grupo=' + grupo + ']');
  const ref = antes && nav.querySelector('[data-open=' + antes + ']');
  if (ref) ref.before(b); else nav.append(b);
  return body;
}
// Dónde aparece cada fila nueva del menú de Más: [grupo, fila ancla].
const LUGAR_DEFAULT = ['nosotros', 'phrases'];
const LUGAR = {
  frasco: ['nosotros', 'checkin'], vales: ['nosotros', 'checkin'], paseos: ['nosotros', 'checkin'], consuelo: ['nosotros', 'checkin'], voz: ['nosotros', 'manual'], capsula: ['nosotros', 'manual'],
  ahorro: ['dia', 'cycle'], reto: ['juegos', ''], esto: ['juegos', ''], quiz: ['juegos', ''],
};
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
  for (const f of FEATURES) { f.inner.gate(!!f.s); if (f.s) { try { f.render(f.s); } catch (e) { console.warn(f.id, e); } } }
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
      const seg = el('div', 'seg energy'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Tu energía hoy');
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
  let seen = null; // hora (ISO) desde la que se vibra
  return {
    id: 'vibra', quiet: true, mount: () => el('div'), tables: [],
    async load() { return true; },
    build() {},
    render() {
      const mine = S.activity.filter(a => a.kind === 'ping' && a.user_id !== ME()), last = mine.reduce((m, a) => a.created_at > m ? a.created_at : m, '');
      if (seen !== null && !document.hidden && mine.some(a => a.created_at > seen && Date.now() - new Date(a.created_at) < 12e4 && (a.value === 'pienso' || a.value === 'abrazoYa')) && navigator.vibrate) navigator.vibrate([180, 90, 180]);
      seen = seen === null ? new Date().toISOString() : last > seen ? last : seen;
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
        if (error && error.code !== '23505') needs(error); else { if (!error) C.toast('¡Reto cumplido! 🎉'); C.refreshSoon(); }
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
  const target = () => {
    const t = today(), sd = S.couple.start_date; let y = +t.slice(0, 4);
    const at = yy => dstr(new Date(yy, +sd.slice(5, 7) - 1, +sd.slice(8, 10)));
    if (at(y) <= t) y++;
    const o = at(y); return new Date(+o.slice(0, 4), +o.slice(5, 7) - 1, +o.slice(8, 10));
  };
  return {
    id: 'capsula', title: 'Cápsula del tiempo', icon: 'i-letter', tables: [],
    async load() { return true; },
    build(root) {
      when = el('p', 'hint'); ta = el('textarea'); ta.rows = 6; ta.maxLength = 4000; ta.placeholder = 'Para cuando la abramos…'; ta.setAttribute('aria-label', 'Texto de la cápsula');
      btn = el('button', 'primary', 'Guardar cápsula'); btn.type = 'button';
      btn.onclick = () => C.busy(btn, async () => {
        const body = ta.value.trim(), p = C.partner(); if (!body || !p) { C.toast(p ? 'Escribe algo primero' : 'Falta tu pareja'); return; }
        if (!S.couple.start_date) { C.toast('Pon su fecha en Ajustes primero'); return; }
        const d = target(), open_at = dstr(d) + 'T09:00:00-06:00';
        const { error } = await insertRow('letters', { to_user: p.user_id, kind: 'carta', title: 'Cápsula del tiempo 🕰️', body, open_at });
        if (error) fail(error); else { ta.value = ''; C.toast('Cápsula guardada 🕰️'); C.refreshSoon(); }
      });
      root.append(when, ta, btn, el('p', 'hint', 'Va a Cartas como una carta cerrada para tu pareja.'));
    },
    render() { if (!S.couple.start_date) { when.textContent = 'Pon su fecha en Ajustes para saber cuándo se abre.'; return; } when.textContent = 'Se abrirá el ' + C.fmtDay(target()) + ', su próximo aniversario.'; },
  };
})());

// ---------- Esto o aquello ----------
FEATURES.push((() => {
  let list, score;
  return {
    id: 'esto', title: 'Esto o aquello', icon: 'i-mood', tables: ['choices'],
    async load() {
      const r = await sb.from('choices').select('user_id,idx,pick').eq('couple_id', S.me.couple_id);
      return r.error ? null : r.data || [];
    },
    build(root) { score = el('p', 'hint'); list = el('div'); root.append(el('p', 'hint', 'Elige una opción. Lo que eligió tu pareja se ve cuando tú ya elegiste.'), score, list); },
    render(rows) {
      const pn = (C.partner() || {}).name || 'Tu pareja', both = [];
      list.replaceChildren(...PARES.map((pair, i) => {
        const m = rows.find(r => r.user_id === ME() && r.idx === i), t = rows.find(r => r.user_id !== ME() && r.idx === i);
        const row = el('div', 'box estoRow'), box = el('div', 'esto'), seg = el('div', 'seg');
        pair.forEach((txt, k) => {
          const b = el('button', null, txt); b.type = 'button'; b.disabled = !!m;
          b.setAttribute('aria-selected', !!m && m.pick === k);
          b.onclick = async () => { const { error } = await insertRow('choices', { idx: i, pick: k }); if (error) needs(error); else C.refreshSoon(); };
          seg.append(b);
        });
        box.append(seg);
        if (m && t) { const same = m.pick === t.pick; if (same) both.push(i); box.append(el('small', null, same ? '💞 Coinciden' : pn + ' eligió ' + pair[t.pick])); }
        else if (m) box.append(el('small', null, 'Esperando a ' + pn));
        row.append(box); return row;
      }));
      score.textContent = 'Coincidencias: ' + both.length + ' de ' + PARES.filter((_, i) => rows.some(r => r.user_id === ME() && r.idx === i) && rows.some(r => r.user_id !== ME() && r.idx === i)).length + ' contestadas por los dos';
    },
  };
})());

// ---------- ¿Cuánto me conoces? ----------
FEATURES.push((() => {
  let mineBox, guessBox, score, qIn, aIn;
  return {
    id: 'quiz', title: '¿Cuánto me conoces?', icon: 'i-clock', tables: ['quiz_q', 'quiz_a', 'quiz_guess'],
    async load() {
      const cid = S.me.couple_id;
      const [q, a, g] = await Promise.all([sb.from('quiz_q').select('*').eq('couple_id', cid).order('id', { ascending: false }).limit(200),
        sb.from('quiz_a').select('*').eq('couple_id', cid), sb.from('quiz_guess').select('*').eq('couple_id', cid)]);
      return q.error || a.error || g.error ? null : { q: q.data || [], a: a.data || [], g: g.data || [] };
    },
    build(root) {
      root.append(el('p', 'hint', 'Escribe preguntas sobre ti con su respuesta. Tu pareja intenta adivinar y luego ve la correcta.'));
      const f = el('form'); qIn = el('input'); aIn = el('input');
      for (const [i, ph, m] of [[qIn, 'Una pregunta sobre ti (¿Mi color favorito?)', 100], [aIn, 'La respuesta correcta', 100]]) { i.type = 'text'; i.maxLength = m; i.placeholder = ph; i.setAttribute('aria-label', ph); i.required = true; }
      const b = el('button', 'primary', 'Agregar pregunta'); b.type = 'submit'; f.append(qIn, aIn, b);
      f.onsubmit = async e => {
        e.preventDefault();
        await C.busy(b, async () => {
          const { data, error } = await insertRow('quiz_q', { question: qIn.value.trim() }).select('id').single();
          if (error) { needs(error); return; }
          const r = await insertRow('quiz_a', { quiz_id: data.id, answer: aIn.value.trim() });
          if (r.error) { await sb.from('quiz_q').delete().eq('id', data.id); needs(r.error); return; }
          qIn.value = aIn.value = ''; C.toast('Pregunta agregada'); C.refreshSoon();
        });
      };
      score = el('p', 'hint'); guessBox = el('div'); mineBox = el('div');
      root.append(f, sub('Para adivinar'), score, guessBox, sub('Mis preguntas'), mineBox);
    },
    render({ q, a, g }) {
      const pn = (C.partner() || {}).name || 'Tu pareja';
      const theirs = q.filter(x => x.user_id !== ME()), mine = q.filter(x => x.user_id === ME());
      const myG = id => g.find(x => x.quiz_id === id && x.user_id === ME()), ans = id => (a.find(x => x.quiz_id === id) || {}).answer;
      const ok = theirs.filter(x => (myG(x.id) || {}).ok === true).length, done = theirs.filter(x => (myG(x.id) || {}).ok != null).length;
      score.textContent = done ? 'Aciertos: ' + ok + ' de ' + done : '';
      guessBox.replaceChildren(...theirs.map(x => {
        const row = el('div', 'box'), mg = myG(x.id); row.append(el('p', 'q', x.question));
        if (!mg) {
          const f = el('form', 'row'), i = el('input'); i.type = 'text'; i.maxLength = 100; i.placeholder = 'Tu respuesta'; i.setAttribute('aria-label', 'Tu respuesta'); i.required = true;
          const b = el('button', 'primary small', 'Adivinar'); b.type = 'submit'; f.append(i, b);
          f.onsubmit = async e => { e.preventDefault(); await C.busy(b, async () => { const { error } = await insertRow('quiz_guess', { quiz_id: x.id, guess: i.value.trim() }); if (error) needs(error); else C.refreshSoon(); }); };
          row.append(f);
        } else {
          row.append(el('p', 'hint', 'Tú dijiste: ' + mg.guess), el('p', null, 'Respuesta: ' + (ans(x.id) || '…')));
          if (mg.ok == null) {
            const seg = el('div', 'seg');
            for (const [v, t] of [[true, '✓ Acerté'], [false, '✗ No acerté']]) { const b = el('button', null, t); b.type = 'button'; b.onclick = async () => { const { error } = await sb.from('quiz_guess').update({ ok: v }).eq('quiz_id', x.id).eq('user_id', ME()); if (error) fail(error); else C.refreshSoon(); }; seg.append(b); }
            row.append(seg);
          } else row.append(el('p', 'hint', mg.ok ? '✓ ¡Acertaste!' : '✗ Esta vez no'));
        }
        return row;
      }));
      if (!theirs.length) guessBox.append(el('p', 'hint', pn + ' aún no escribe preguntas.'));
      mineBox.replaceChildren(...mine.map(x => {
        const gs = g.find(y => y.quiz_id === x.id && y.user_id !== ME());
        const t = el('div', null, x.question); t.append(el('small', null, 'Respuesta: ' + (ans(x.id) || '') + (gs ? ' · ' + pn + ' dijo: ' + gs.guess + (gs.ok == null ? '' : gs.ok ? ' ✓' : ' ✗') : ' · sin adivinar')));
        return ul(li(t, xBtn('Quitar pregunta', async () => { const { error } = await sb.from('quiz_q').delete().eq('id', x.id); if (error) fail(error); else C.refreshSoon(); })));
      }));
      if (!mine.length) mineBox.append(el('p', 'hint', 'Aún no escribes preguntas.'));
    },
  };
})());

// ---------- Meta de ahorro ----------
FEATURES.push((() => {
  let box;
  const amt = v => { const n = parseMoney(v); return n && n < 1e6 ? n : null; };
  const numIn = ph => { const i = el('input'); i.type = 'text'; i.inputMode = 'decimal'; i.autocomplete = 'off'; i.placeholder = ph; i.setAttribute('aria-label', ph); i.required = true; return i; };
  return {
    id: 'ahorro', title: 'Meta de ahorro', icon: 'i-money', tables: ['goals', 'goal_adds'],
    async load() {
      const cid = S.me.couple_id, [g, a] = await Promise.all([sb.from('goals').select('*').eq('couple_id', cid).order('id'), sb.from('goal_adds').select('*').eq('couple_id', cid)]);
      return g.error || a.error ? null : { g: g.data || [], a: a.data || [] };
    },
    build(root) {
      root.append(el('p', 'hint', 'Una meta compartida: cada quien anota lo que aporta y los dos ven el avance.'));
      const f = el('form'), n = el('input'), t = numIn('Cuánto quieren juntar ($)'); n.type = 'text'; n.maxLength = 60; n.placeholder = 'Viaje, regalo, fondo de emergencia…'; n.setAttribute('aria-label', 'Nombre de la meta'); n.required = true;
      const b = el('button', 'primary', 'Crear meta'); b.type = 'submit'; f.append(n, t, b);
      f.onsubmit = async e => {
        e.preventDefault(); const target = parseMoney(t.value);
        if (!target || target >= 1e7) { C.toast(MONEY_HELP); return; }
        await C.busy(b, async () => { const { error } = await insertRow('goals', { title: n.value.trim(), target }); if (error) needs(error); else { n.value = t.value = ''; C.refreshSoon(); } });
      };
      box = el('div'); root.append(f, box);
    },
    render({ g, a }) {
      box.replaceChildren(...g.map(x => {
        const adds = a.filter(y => y.goal_id === x.id), got = adds.reduce((s, y) => s + +y.amount, 0), pct = Math.min(100, Math.round(got / x.target * 100));
        const card = el('div', 'box'), bar = el('div', 'bar'), fill = el('i'); fill.style.width = pct + '%'; bar.append(fill); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', pct + '% de la meta');
        const who = [S.me, C.partner()].filter(Boolean).map(m => (m.user_id === ME() ? 'Tú' : m.name) + ' ' + money(adds.filter(y => y.user_id === m.user_id).reduce((s, y) => s + +y.amount, 0))).join(' · ');
        const head = el('div', 'goalHead'); head.append(el('b', null, x.title), xBtn('Quitar meta ' + x.title, async () => { if (!confirm('¿Quitar esta meta? También se borran todos sus aportes.')) return; const { error } = await sb.from('goals').delete().eq('id', x.id); if (error) fail(error); else C.refreshSoon(); }));
        card.append(head, bar, el('p', 'hint', money(got) + ' de ' + money(x.target) + ' (' + pct + '%)' + (got >= x.target ? ' 🎉' : '')), el('p', 'hint', who));
        const f = el('form', 'row'), i = numIn('Aportar $'), b = el('button', 'primary small', 'Aportar'); b.type = 'submit'; f.append(i, b);
        f.onsubmit = async e => { e.preventDefault(); const v = amt(i.value); if (!v) { C.toast(MONEY_HELP); return; } await C.busy(b, async () => { const { error } = await insertRow('goal_adds', { goal_id: x.id, amount: v }); if (error) needs(error); else { C.toast('Aporte guardado'); C.refreshSoon(); } }); };
        card.append(f); return card;
      }));
      if (!g.length) box.append(el('p', 'hint', 'Aún no hay metas.'));
    },
  };
})());

// ---------- Mensajes de voz (hasta 30 s) ----------
FEATURES.push((() => {
  const MAX = 30, MIMES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  let rec, chunks, stream, timer, t0, blob, mime, preview, recBtn, status, sendRow, list, player, prevUrl;
  const canRec = () => !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const stopTracks = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
  const reset = () => { clearInterval(timer); blob = null; if (prevUrl) URL.revokeObjectURL(prevUrl); prevUrl = null; preview.removeAttribute('src'); preview.hidden = true; sendRow.hidden = true; recBtn.textContent = '🎙️ Grabar'; recBtn.hidden = false; status.textContent = ''; };
  const stop = () => { if (rec && rec.state === 'recording') rec.stop(); };
  async function start() {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { C.toast('Permite el micrófono para grabar'); return; }
    mime = MIMES.find(m => MediaRecorder.isTypeSupported(m)) || '';
    chunks = []; rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 });
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      clearInterval(timer); stopTracks();
      const secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
      blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }); blob.secs = Math.min(secs, 31);
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      prevUrl = URL.createObjectURL(blob); preview.src = prevUrl; preview.hidden = false; sendRow.hidden = false; recBtn.hidden = true; status.textContent = blob.secs + ' s';
    };
    t0 = Date.now(); rec.start(); recBtn.textContent = '⏹ Detener'; status.textContent = '0 s';
    timer = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); status.textContent = s + ' s de ' + MAX; if (s >= MAX) stop(); }, 250);
  }
  async function send(btn) {
    if (!blob) return;
    const base = blob.type.split(';')[0], ext = base === 'audio/mp4' ? 'm4a' : base === 'audio/ogg' ? 'ogg' : 'webm';
    if (blob.size > 1048576) { C.toast('El mensaje pesa demasiado, graba uno más corto'); return; }
    const path = S.me.couple_id + '/' + ME() + '-' + Date.now() + '.' + ext;
    const up = await sb.storage.from('voz').upload(path, blob, { contentType: base, cacheControl: '3600' });
    if (up.error) { needs(up.error); return; }
    const { error } = await insertRow('voices', { path, secs: blob.secs });
    if (error) { await sb.storage.from('voz').remove([path]); needs(error); return; }
    C.notify('Te dejó un mensaje de voz 🎙️', 'voz'); C.toast('Enviado 🎙️'); reset(); C.refreshSoon();
  }
  return {
    id: 'voz', title: 'Mensajes de voz', icon: 'i-chat', tables: ['voices'],
    async load() {
      const r = await sb.from('voices').select('*').eq('couple_id', S.me.couple_id).order('id', { ascending: false }).limit(30);
      return r.error ? null : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Graba hasta 30 segundos. Solo ustedes dos pueden escucharlo.'));
      const box = el('div', 'box voiceBox'); recBtn = el('button', 'primary', '🎙️ Grabar'); recBtn.type = 'button'; status = el('p', 'hint cdoLine');
      preview = el('audio'); preview.controls = true; preview.hidden = true; preview.className = 'voiceAudio';
      sendRow = el('div', 'row'); sendRow.hidden = true;
      const ok = el('button', 'primary small', 'Enviar'), no = el('button', 'primary ghost small', 'Descartar'); ok.type = no.type = 'button';
      ok.onclick = () => C.busy(ok, () => send(ok)); no.onclick = reset; sendRow.append(ok, no);
      recBtn.onclick = () => { if (rec && rec.state === 'recording') stop(); else start(); };
      if (!canRec()) { recBtn.hidden = true; status.textContent = 'Este navegador no puede grabar audio.'; }
      box.append(recBtn, status, preview, sendRow);
      player = el('audio'); player.className = 'voiceAudio'; player.controls = true; player.hidden = true;
      list = el('ul', 'list voiceList'); root.append(box, sub('Mensajes'), player, list);
    },
    render(rows) {
      list.replaceChildren(...rows.map(v => {
        const play = el('button', 'voicePlay'); play.type = 'button'; play.textContent = '▶'; play.setAttribute('aria-label', 'Escuchar mensaje de ' + C.nameOf(v.user_id));
        play.onclick = async () => {
          const { data, error } = await sb.storage.from('voz').createSignedUrl(v.path, 300);
          if (error || !data) { fail(error || 'No se pudo cargar'); return; }
          player.src = data.signedUrl; player.hidden = false; player.play().catch(() => {});
        };
        const t = el('div', 't', (v.user_id === ME() ? 'Tú' : C.nameOf(v.user_id)) + ' · ' + v.secs + ' s'); t.append(el('small', null, C.ago(v.created_at)));
        const l = li(play, t);
        if (v.user_id === ME()) l.append(xBtn('Borrar mensaje', async () => {
          await sb.storage.from('voz').remove([v.path]);
          const { error } = await sb.from('voices').delete().eq('id', v.id); if (error) fail(error); else C.refreshSoon();
        }));
        return l;
      }));
      if (!rows.length) list.append(el('li', 'none', 'Aún no hay mensajes.'));
    },
  };
})());

// ---------- Vales canjeables (schema7.sql) ----------
FEATURES.push((() => {
  let form, inp, btn, mine, theirs;
  const ESTADO = { disponible: 'Disponible', canjeado: 'Canjeado: falta cumplirlo', cumplido: 'Cumplido 💞' };
  return {
    id: 'vales', title: 'Vales', icon: 'i-heart', tables: ['vouchers'],
    async load() {
      const r = await sb.from('vouchers').select('*').eq('couple_id', S.me.couple_id).order('created_at', { ascending: false }).limit(200);
      return r.error ? null : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Regálale a tu pareja un vale por algo: un masaje, elegir la película, una cena. Lo canjea con un toque y tú lo cumples.'));
      form = formRow('Vale por…', 100, 'Regalar', async text => {
        const p = C.partner(); if (!p) { C.toast('Falta tu pareja'); return false; }
        const { error } = await insertRow('vouchers', { to_user: p.user_id, text });
        if (error) { /schema cache|does not exist|Could not find/i.test(error.message || '') ? C.toast('Falta correr schema7.sql en Supabase.') : fail(error); return false; }
        C.notify('Te regaló algo 🎁', 'vale'); C.toast('Vale regalado 🎁'); return true;
      });
      mine = el('div'); theirs = el('div');
      root.append(form, sub('Para ti'), mine, sub('Los que regalaste'), theirs);
    },
    render(rows) {
      const pn = (C.partner() || {}).name || 'Tu pareja';
      const upd = async (v, status) => { const { error } = await sb.from('vouchers').update({ status }).eq('id', v.id); if (error) fail(error); else { if (status === 'canjeado') C.notify('Canjeó un vale 🎁', 'vale'); C.refreshSoon(); } };
      const row = (v, who) => {
        const t = el('div', null, v.text); t.append(el('small', null, ESTADO[v.status] + (who ? ' · de ' + who : '')));
        const l = li(t);
        if (v.to_user === ME() && v.status === 'disponible') { const b = el('button', 'primary small', 'Canjear'); b.type = 'button'; b.onclick = () => C.busy(b, () => upd(v, 'canjeado')); l.append(b); }
        else if (v.user_id === ME() && v.status === 'canjeado') { const b = el('button', 'primary small', 'Ya lo cumplí'); b.type = 'button'; b.onclick = () => C.busy(b, () => upd(v, 'cumplido')); l.append(b); }
        if (v.user_id === ME()) l.append(xBtn('Borrar vale', async () => { if (!confirm('¿Borrar este vale?')) return; const { error } = await sb.from('vouchers').delete().eq('id', v.id); if (error) fail(error); else C.refreshSoon(); }));
        return l;
      };
      const a = rows.filter(v => v.to_user === ME()), b = rows.filter(v => v.user_id === ME());
      mine.replaceChildren(ul(...a.map(v => row(v, pn))));
      theirs.replaceChildren(ul(...b.map(v => row(v))));
      if (!a.length) mine.firstChild.append(el('li', 'none', 'Aún no tienes vales de ' + pn + '.'));
      if (!b.length) theirs.firstChild.append(el('li', 'none', 'Aún no has regalado ninguno.'));
    },
  };
})());

// ---------- Bitácora de paseos (schema7.sql) ----------
FEATURES.push((() => {
  let count, list, place, note, when, stars = 0, starBtns = [], btn, form;
  const paint = () => starBtns.forEach((b, i) => { b.setAttribute('aria-pressed', i < stars); b.textContent = i < stars ? '★' : '☆'; });
  return {
    id: 'paseos', title: 'Bitácora de paseos', icon: 'i-heart', tables: ['walks'],
    async load() {
      const r = await sb.from('walks').select('*').eq('couple_id', S.me.couple_id).order('day', { ascending: false }).order('id', { ascending: false }).limit(500);
      return r.error ? null : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Anoten a dónde salieron juntos: lugar, cómo les fue y una nota. Con el tiempo es su historia de citas.'));
      count = el('p', 'q center');
      form = el('form'); place = el('input'); place.type = 'text'; place.maxLength = 80; place.placeholder = 'Lugar (café, parque, restaurante…)'; place.setAttribute('aria-label', 'Lugar'); place.required = true;
      note = el('input'); note.type = 'text'; note.maxLength = 200; note.placeholder = 'Nota (opcional)'; note.setAttribute('aria-label', 'Nota');
      when = el('input'); when.type = 'date'; when.max = today(); when.setAttribute('aria-label', 'Fecha del paseo');
      const sr = el('div', 'row'); sr.setAttribute('role', 'group'); sr.setAttribute('aria-label', 'Calificación');
      for (let i = 1; i <= 5; i++) { const b = el('button', 'ghost', '☆'); b.type = 'button'; b.setAttribute('aria-label', i + (i === 1 ? ' estrella' : ' estrellas')); b.onclick = () => { stars = stars === i ? 0 : i; paint(); }; starBtns.push(b); sr.append(b); }
      btn = el('button', 'primary', 'Guardar paseo'); btn.type = 'submit';
      form.append(place, note, when, sr, btn);
      form.onsubmit = async e => {
        e.preventDefault(); const p = place.value.trim(); if (!p) return;
        await C.busy(btn, async () => {
          const t = today(), row = { day: when.value && when.value <= t ? when.value : t, place: p }; if (note.value.trim()) row.note = note.value.trim(); if (stars) row.stars = stars;
          const { error } = await insertRow('walks', row);
          if (error) { /schema cache|does not exist|Could not find/i.test(error.message || '') ? C.toast('Falta correr schema7.sql en Supabase.') : fail(error); return; }
          place.value = ''; note.value = ''; when.value = ''; stars = 0; paint(); C.toast('Paseo guardado 🌿'); C.refreshSoon();
        });
      };
      list = el('ul', 'list'); root.append(count, form, sub('Sus paseos'), list); paint();
    },
    render(rows) {
      const y = today().slice(0, 4), n = rows.filter(r => r.day.slice(0, 4) === y).length;
      count.textContent = n ? C.plural(n, 'paseo', 'paseos') + ' juntos en ' + y : 'Todavía no hay paseos este año';
      list.replaceChildren(...rows.slice(0, 60).map(r => {
        const t = el('div', null, r.place); t.append(el('small', null, nice(r.day) + (r.stars ? ' · ' + '★'.repeat(r.stars) : '') + (r.note ? ' · ' + r.note : '')));
        const l = li(t);
        if (r.user_id === ME()) l.append(xBtn('Borrar paseo', async () => { if (!confirm('¿Borrar este paseo?')) return; const { error } = await sb.from('walks').delete().eq('id', r.id); if (error) fail(error); else C.refreshSoon(); }));
        return l;
      }));
      if (!rows.length) list.append(el('li', 'none', 'Aún no hay paseos. ¡Anoten el primero!'));
    },
  };
})());

// ---------- Caja de consuelo (schema7.sql) ----------
FEATURES.push((() => {
  let pick, mine, theirs, need;
  return {
    id: 'consuelo', title: 'Caja de consuelo', icon: 'i-heart', tables: ['comfort_items'],
    async load() {
      const r = await sb.from('comfort_items').select('*').eq('couple_id', S.me.couple_id).order('created_at', { ascending: false }).limit(300);
      return r.error ? null : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Anota lo que te anima en un mal día: una canción, una comida, un plan. Tu pareja lo ve y sabe cómo ayudarte.'));
      const form = formRow('Me anima…', 200, 'Guardar', async text => {
        const { error } = await insertRow('comfort_items', { text });
        if (error) { /schema cache|does not exist|Could not find/i.test(error.message || '') ? C.toast('Falta correr schema7.sql en Supabase.') : fail(error); return false; }
        C.toast('Guardado en tu caja 💛'); return true;
      });
      need = el('button', 'primary ghost', 'Lo necesito'); need.type = 'button'; pick = el('p', 'q center');
      mine = el('div'); theirs = el('div');
      root.append(form, need, pick, sub('Tu caja'), mine, theirs);
    },
    render(rows) {
      const pn = (C.partner() || {}).name || 'Tu pareja', a = rows.filter(r => r.user_id === ME()), b = rows.filter(r => r.user_id !== ME());
      need.disabled = !a.length;
      need.onclick = () => { pick.textContent = '💛 ' + a[Math.floor(Math.random() * a.length)].text; };
      const none = t => el('li', 'none', t);
      mine.replaceChildren(ul(...a.map(r => { const l = li(el('div', null, r.text)); l.append(xBtn('Quitar de la caja', async () => { const { error } = await sb.from('comfort_items').delete().eq('id', r.id); if (error) fail(error); else C.refreshSoon(); })); return l; })));
      if (!a.length) mine.firstChild.append(none('Tu caja está vacía. Agrega lo primero que te anima.'));
      theirs.replaceChildren(sub('Lo que anima a ' + pn), ul(...b.map(r => li(el('div', null, r.text)))));
      if (!b.length) theirs.lastChild.append(none(pn + ' aún no ha guardado nada.'));
    },
  };
})());

export const TABLES = FEATURES.flatMap(f => f.tables || []);
