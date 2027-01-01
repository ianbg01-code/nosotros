// Cuidado (2): más funciones de pareja. Cada una se registra en FEATURES y crea su hoja y su fila del menú.
// Si falta su tabla en la base (schema6.sql sin correr), la hoja avisa y el resto de la app sigue igual.
import { TIME_ZONE } from './config.js';
import { RETOS, RETOS_RETIRADOS, PARES, QUIZ, QUIZ_RETIRADOS, semanaPares } from './ideas.js';

let C, sb, S, $, el;
export const TITLES = {};
export const FEATURES = [];
export const MISSING = 'Esta parte aún se está preparando. Vuelve en un ratito.';
const ME = () => S.user.id;
const THEM = () => { const p = C.partner(); return p ? p.user_id : null; };
const fail = e => C.toast(C.errText(e));
// Solo es "falta la tabla" si la base lo dice; un fallo de red o de permisos no lo es.
export const isMissing = e => /does not exist|schema cache|Could not find|42P01|PGRST20|kind_check|Bucket not found/i.test(((e && e.code) || '') + ' ' + ((e && e.message) || ''));
const OFFLINE = 'No se pudo cargar. Revisa tu conexión.';
const needs = e => isMissing(e) ? C.toast(MISSING) : fail(e);
// Para load(): tabla faltante = null (aviso); otro error se lanza y se conserva lo que ya había.
const bad = e => { if (isMissing(e)) return null; throw e; };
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
  const miss = el('p', 'hint notice', MISSING), inner = el('div'), retry = el('button', 'primary ghost retryBtn', 'Reintentar');
  retry.type = 'button'; retry.onclick = () => C.busy(retry, async () => { C.refreshSoon(); await new Promise(r => setTimeout(r, 900)); });
  miss.hidden = retry.hidden = true; body.append(miss, retry, inner);
  // off: hubo un fallo pasajero (red) y no hay datos previos; no es que falte la tabla.
  inner.gate = (ok, off) => { miss.textContent = off ? OFFLINE : MISSING; miss.hidden = ok || !!quiet; retry.hidden = ok || !off || !!quiet; inner.hidden = !ok; };
  return inner;
}
function home() {
  let h = $('cuidadoHome');
  if (!h) { h = el('div'); h.id = 'cuidadoHome'; h.className = 'cdoHome'; $('moods').after(h); }
  const d = el('div'); h.append(d); return d;
}
function sheetFeature(f) {
  const panel = el('div', 'panel'), body = el('div'); panel.id = 'p-' + f.id; panel.append(body);
  $('p-checkin').after(panel);
  TITLES[f.id] = f.title; C.TITLES[f.id] = f.title;
  const b = el('button'); b.type = 'button'; b.dataset.open = f.id;
  b.innerHTML = '<svg aria-hidden="true"><use href="#' + f.icon + '"/></svg><span></span><svg class="chev" aria-hidden="true"><use href="#i-chev"/></svg>';
  b.querySelector('span').textContent = f.title;
  // Grupo del menú de Más y fila antes de la cual va (sin fila ancla: al final del grupo).
  const [grupo, antes] = LUGAR[f.id] || LUGAR_DEFAULT;
  panel.dataset.grupo = grupo;
  const nav = document.querySelector('#v-more nav.menu[data-grupo=' + grupo + ']');
  const ref = antes && nav.querySelector('[data-open=' + antes + ']');
  if (ref) ref.before(b); else nav.append(b);
  // Juegos: cada tarjeta dice cómo van esta semana (f.estado).
  if (f.estado) { f.linea = el('small', 'jgLinea'); b.querySelector('span').after(f.linea); }
  return body;
}
// Dónde aparece cada fila nueva del menú de Más: [grupo, fila ancla].
const LUGAR_DEFAULT = ['cuidar', ''];
const LUGAR = {
  frasco: ['cuidar', 'phrases'], consuelo: ['cuidar', 'phrases'], voz: ['cuidar', 'phrases'], capsula: ['cuidar', 'phrases'],
  rutina: ['juntos', ''], recetas: ['juntos', ''], cancion: ['juntos', ''], paseos: ['juntos', ''], lugares: ['juntos', ''], vales: ['juntos', ''],
  ano: ['fechas', ''], tradiciones: ['fechas', ''],
  reto: ['juegos', ''], esto: ['juegos', ''], quiz: ['juegos', ''],
  ahorro: ['casa', 'cycle'],
};
const ul = (...c) => { const u = el('ul', 'list'); u.append(...c); return u; };
const li = (...c) => { const l = el('li'); l.append(...c); return l; };
// Encabezado propio de cada hoja: icono grande y la descripción al lado.
export function featHead(root, icon) {
  const p = root.querySelector(':scope>p.hint'); if (!p) return;
  const h = el('div', 'featHead'), ic = el('span', 'featIc'); ic.append(ico(icon)); h.append(ic); p.replaceWith(h); h.append(p); root.prepend(h);
}
const xBtn = (label, fn) => { const b = el('button'); b.type = 'button'; b.innerHTML = C.X_ICON; b.setAttribute('aria-label', label); b.onclick = fn; return b; };
const sub = t => el('h3', 'sub', t);
const ico = id => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use'); s.setAttribute('class', 'btnIc'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#' + id); s.append(u); return s; };
const label = (b, id, text) => b.replaceChildren(ico(id), document.createTextNode(text));
const FOLD = { paseos: 'Anotar un paseo', lugares: 'Agregar un lugar', recetas: 'Agregar una receta', tradiciones: 'Agregar una tradición', cancion: 'Elegir mi canción de la semana', ahorro: 'Crear una meta', rutina: 'Agregar un paso' };
function formRow(ph, max, btn, onSubmit) {
  const f = el('form', 'row'), i = el('input'); i.type = 'text'; i.maxLength = max; i.placeholder = ph; i.setAttribute('aria-label', ph); i.required = true;
  const b = el('button', 'primary small', btn); b.type = 'submit';
  f.append(i, b);
  f.onsubmit = async e => { e.preventDefault(); const v = i.value.trim(); if (!v) return; await C.busy(b, async () => { if (await onSubmit(v)) { i.value = ''; C.refreshSoon(); } }); };
  return f;
}

// Deshacer: la pantalla ya muestra el cambio, pero se guarda hasta que pasan 5 s (o al salir de la app).
// Así "Deshacer" funciona también donde la base no permite regresar un estado (vales).
const esperando = new Set();
export const isPending = key => esperando.has(key);
let curUndo = null;
export function later(key, msg, commit, redraw) {
  if (curUndo) curUndo.run();
  let bar = $('undoBar');
  if (!bar) { bar = el('div', 'undoBar'); bar.id = 'undoBar'; bar.setAttribute('role', 'status'); document.body.append(bar); }
  const txt = el('span', null, msg), b = el('button', null, 'Deshacer'); b.type = 'button';
  bar.replaceChildren(txt, b);
  esperando.add(key); redraw();
  void bar.offsetWidth; bar.classList.add('show');
  const me = {
    end() { clearTimeout(me.t); if (curUndo === me) curUndo = null; bar.classList.remove('show'); },
    async run() { me.end(); try { await commit(); } catch (e) { fail(e); } esperando.delete(key); C.refreshSoon(); },
  };
  me.t = setTimeout(me.run, 5000);
  b.onclick = () => { me.end(); esperando.delete(key); redraw(); };
  curUndo = me;
}
const flushUndo = () => { if (curUndo) curUndo.run(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) flushUndo(); });
addEventListener('pagehide', flushUndo);
// Medidor de Juegos: texto y barra (solo transform).
const medidor = (txt, n, de) => { const d = el('div', 'jgMed'), b = el('div', 'bar'), i = el('i'); i.style.transform = 'scaleX(' + (de ? n / de : 0) + ')'; b.append(i); d.append(el('p', null, txt), b); return d; };
// Botón de texto "Deshacer" para lo que sí se puede borrar después.
const undoLink = fn => { const b = el('button', 'undoLink', 'Deshacer'); b.type = 'button'; b.onclick = () => C.busy(b, fn); return b; };
const borrar = async (table, q) => { const { error } = await q(sb.from(table).delete()); if (error) needs(error); else C.refreshSoon(); };
// Supabase entrega como mucho 1000 filas por consulta: se piden páginas hasta el tope.
// mk() debe devolver una consulta nueva con order() estable (para que las páginas no se repitan).
async function todas(mk, tope) {
  const out = [];
  for (let from = 0; from < tope; from += 1000) {
    const r = await mk().range(from, from + 999);
    if (r.error) return r;
    out.push(...(r.data || []));
    if ((r.data || []).length < 1000) break;
  }
  return { data: out, error: null };
}

export function setup(ctx) {
  C = ctx; ({ sb, S, $, el } = ctx);
  for (const f of FEATURES) {
    const root = f.mount ? f.mount() : sheetFeature(f);
    f.inner = gate(root, !!f.quiet);
    f.build(f.inner);
    if (!f.mount) featHead(f.inner, f.head || f.icon);
    // Lo guardado va primero; el formulario se pliega (abierto si aún no hay nada).
    const fm = FOLD[f.id] && [...f.inner.children].find(x => x.tagName === 'FORM');
    if (fm) { const d = el('details', 'secBox addBox'); d.append(el('summary', null, FOLD[f.id])); fm.replaceWith(d); d.append(fm); f.fold = d; }
  }
}
export async function load() {
  await Promise.all(FEATURES.map(async f => {
    try { f.s = await f.load(); f.off = false; }
    catch (e) { if (isMissing(e)) { f.s = null; f.off = false; } else f.off = true; console.warn('[cuidado]', f.id, e); }
    // El detalle técnico va a la consola; la pantalla solo dice qué pasa.
    if (!f.s && !f.off && f.tables && f.tables.length) console.warn('[cuidado] sin datos de', f.id, '· tablas:', f.tables.join(', '), '· revisar schema6.sql / schema7.sql');
  }));
}
export function render() {
  if (!S.members.length) return;
  for (const f of FEATURES) {
    f.inner.gate(!!f.s, f.off); if (!f.s) continue;
    try { f.render(f.s); if (f.linea) f.linea.textContent = f.estado(f.s); } catch (e) { console.warn(f.id, e); }
    if (f.fold && !f.fold.dataset.set) { f.fold.dataset.set = '1'; const s = f.s, n = Array.isArray(s) ? s.length : (s.recipes || s.t || s.g || s.items || [1]).length; f.fold.open = !n; }
  }
  renderValesHome();
}

// ---------- Inicio: vales por canjear (D5) ----------
// Línea tipo boleto que aparece en Inicio solo si hay vales disponibles para mí.
function renderValesHome() {
  const box = $('valesHome'); if (!box) return;
  const v = FEATURES.find(f => f.id === 'vales'), n = v && v.s ? v.s.filter(x => x.to_user === ME() && x.status === 'disponible').length : 0;
  box.hidden = !n;
  if (!n) return;
  $('valesN').textContent = n;
  $('valesW').textContent = n === 1 ? 'vale por canjear' : 'vales por canjear';
  box.setAttribute('aria-label', 'Tienes ' + C.plural(n, 'vale', 'vales') + ' por canjear');
}

// ---------- Frasco de gratitud ----------
FEATURES.push((() => {
  let list, jar, pick, form, inp, btn;
  return {
    id: 'frasco', title: 'Frasco de gratitud', icon: 'i-jar', tables: ['thanks'],
    async load() {
      const r = await sb.from('thanks').select('*').eq('couple_id', S.me.couple_id).order('day', { ascending: false }).limit(1000);
      return r.error ? bad(r.error) : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Una línea al día sobre algo que tu pareja hizo y agradeces. Se juntan en un frasco que se puede abrir.'));
      form = el('form'); inp = el('input'); inp.type = 'text'; inp.maxLength = 140; inp.placeholder = 'Hoy agradezco que…'; inp.setAttribute('aria-label', 'Tu gratitud de hoy');
      btn = el('button', 'primary', 'Guardar de hoy'); btn.type = 'submit';
      form.append(inp, btn);
      form.onsubmit = async e => {
        e.preventDefault(); const text = inp.value.trim(); if (!text) { C.toast('Escribe algo primero'); return; }
        await C.busy(btn, async () => {
          const { error } = await sb.from('thanks').upsert({ couple_id: S.me.couple_id, user_id: ME(), day: today(), text }, { onConflict: 'user_id,day' });
          if (error) needs(error); else { delete inp.dataset.dirty; delete inp.dataset.typed; C.toast('Al frasco', 'i-jar'); C.refreshSoon(); }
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
      const art = el('div', 'jarArt'); art.setAttribute('aria-hidden', 'true'); art.append(ico('i-jar'), el('b', null, String(them.length)));
      jar.replaceChildren(art, el('p', 'hint center', pn + ' ha puesto ' + C.plural(them.length, 'papelito', 'papelitos') + ' para ti.'));
      const open = el('button', 'primary ghost', 'Sacar un papelito'); open.type = 'button'; open.disabled = !them.length;
      // No repite el papelito que acabas de leer.
      open.onclick = () => { const o = them.filter(r => '“' + r.text + '” · ' + nice(r.day) !== pick.textContent), l = o.length ? o : them, r = l[Math.floor(Math.random() * l.length)]; pick.textContent = '“' + r.text + '” · ' + nice(r.day); pick.classList.remove('sale'); void pick.offsetWidth; pick.classList.add('sale'); };
      jar.append(open, pick);
      if (mine) { const q = el('button', 'undoLink', 'Quitar la de hoy'); q.type = 'button'; q.onclick = async () => { if (!confirm('¿Quitar tu papelito de hoy?')) return; delete inp.dataset.dirty; inp.value = ''; await borrar('thanks', d => d.eq('user_id', ME()).eq('day', today())); }; jar.append(q); }
      list.replaceChildren(...(them.slice(0, 30).map(r => { const t = el('div', null, r.text); t.append(el('small', null, nice(r.day))); return li(t); })));
      if (!them.length) list.append(el('li', 'none', 'Aún no hay papelitos de ' + pn + '.'));
    },
  };
})());

// ---------- Semáforo de energía (junto al ánimo, en Inicio) ----------
FEATURES.push((() => {
  const LV = [['alta', 'Con batería'], ['media', 'A medias'], ['baja', 'Necesito espacio']];
  let line, thumb, btns = {}, shown = null, pend = null;
  const show = v => {
    shown = v; const i = LV.findIndex(x => x[0] === v);
    for (const [k] of LV) { btns[k].setAttribute('aria-pressed', v === k); }
    thumb.style.opacity = i < 0 ? 0 : 1; if (i >= 0) thumb.style.transform = 'translateX(' + i * 100 + '%)';
  };
  return {
    id: 'energia', quiet: true, mount: home, tables: [],
    async load() {
      const r = await sb.from('moods').select('user_id,energy').eq('couple_id', S.me.couple_id);
      return r.error ? bad(r.error) : r.data || [];
    },
    build(root) {
      const seg = el('div', 'seg energy'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Tu energía hoy');
      thumb = el('span', 'eThumb'); thumb.setAttribute('aria-hidden', 'true'); seg.append(thumb);
      for (const [k, t] of LV) {
        const b = el('button', null, t); b.type = 'button'; btns[k] = b;
        // Cambia al instante (y se mueve el resaltado); si no se pudo guardar, regresa a como estaba.
        b.onclick = async () => {
          const before = shown, next = before === k ? null : k;
          pend = { v: next, at: Date.now() }; show(next);
          if (navigator.vibrate) navigator.vibrate(8);
          const { data, error } = await sb.from('moods').update({ energy: next }).eq('user_id', ME()).select();
          if (error || !data || !data.length) { pend = null; show(before); if (error) fail(error); else C.toast('Primero elige tu ánimo', 'i-mood'); return; }
          C.toast(next ? 'Energía: ' + LV.find(x => x[0] === next)[1] : 'Energía quitada', 'i-mood'); C.refreshSoon();
        };
        seg.append(b);
      }
      line = el('p', 'hint cdoLine');
      const wrap = el('div', 'energyPick'); wrap.append(el('p', 'kicker', 'Tu energía hoy'), seg);
      $('p-mood').prepend(wrap); root.append(line);
    },
    render(rows) {
      const saved = (rows.find(r => r.user_id === ME()) || {}).energy || null, p = C.partner(), theirs = p && (rows.find(r => r.user_id === p.user_id) || {}).energy;
      // Mientras llega lo guardado, se respeta lo que acabas de tocar.
      if (pend && (saved === pend.v || Date.now() - pend.at > 8000)) pend = null;
      show(pend ? pend.v : saved);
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
    // Si marcan la misma hora (misma ciudad) no aporta nada.
    line.parentNode.hidden = !(a && b && a !== b);
    if (a && b) line.textContent = 'Tú ' + a + ' · ' + p.name + ' ' + b;
  };
  return {
    id: 'relojes', quiet: true, mount: home, tables: [],
    async load() {
      const r = await sb.from('members').select('user_id,tz').eq('couple_id', S.me.couple_id);
      if (r.error) return bad(r.error);
      const tz = MYTZ(), me = r.data.find(m => m.user_id === ME());
      if (!saved && tz && me && me.tz !== tz) { saved = true; const u = await sb.from('members').update({ tz }).eq('user_id', ME()); if (!u.error) me.tz = tz; }
      return r.data;
    },
    build(root) { line = el('p', 'hint cdoLine'); root.append(line); timer = setInterval(() => { if (!document.hidden) draw(); }, 30000); }, // con la app en segundo plano no se redibuja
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
    id: 'visitas', mount: () => { const d = el('div'); $('evMeet').append(d); return d; }, tables: [],
    async load() { return true; },
    build(root) {
      root.append(sub('Cuando nos veamos'), el('p', 'hint', 'Lo que quieren hacer la próxima vez que se vean.'),
        formRow('Ir por tacos, ver una peli…', 100, 'Agregar', async title => {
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
        ck.onclick = async () => { ck.setAttribute('aria-pressed', !p.done_on); const { error } = await sb.from('plans').update({ done_on: p.done_on ? null : today() }).eq('id', p.id); if (error) { ck.setAttribute('aria-pressed', !!p.done_on); fail(error); } else C.refreshSoon(); };
        const l = li(ck, el('div', 't', p.title), xBtn('Quitar ' + p.title, async () => { if (!confirm('¿Quitar "' + p.title + '"?')) return; const { error } = await sb.from('plans').delete().eq('id', p.id); if (error) fail(error); else C.refreshSoon(); }));
        if (p.done_on) l.className = 'done'; return l;
      }));
      if (!items.length) ulist.append(el('li', 'none', 'Aún no hay nada en la lista.'));
    },
  };
})());

// ---------- Reto de la semana: plans con kind 'reto' (título = lunes de la semana) ----------
FEATURES.push((() => {
  let q, btn, done, count, num, vacio, box, tira;
  const delReto = () => S.plans.filter(p => p.kind === 'reto');
  const idx = w => Math.floor(Date.UTC(+w.slice(0, 4), +w.slice(5, 7) - 1, +w.slice(8, 10)) / 6048e5);
  return {
    id: 'reto', title: 'Reto de la semana', icon: 'i-trophy', tables: [],
    estado: () => { if (delReto().some(p => p.title === weekKey())) return 'Cumplido esta semana'; let ri = idx(weekKey()) % RETOS.length; while (RETOS_RETIRADOS.has(ri)) ri = (ri + 1) % RETOS.length; return RETOS[ri]; },
    async load() { return true; },
    build(root) {
      q = el('p', 'q center'); btn = el('button', 'primary', '¡Lo hicimos!'); btn.type = 'button'; done = el('p', 'hint'); count = el('p', 'hint');
      btn.onclick = () => C.busy(btn, async () => {
        const { error } = await insertRow('plans', { title: weekKey(), kind: 'reto', done_on: today() });
        if (error && error.code !== '23505') needs(error); else { if (!error) C.toast('¡Reto cumplido!', 'i-sparkle'); C.refreshSoon(); }
      });
      box = el('div', 'box jgReto'); box.append(el('p', 'estoN', 'Esta semana'), q, btn, done);
      // Las últimas 8 semanas: una medalla por semana cumplida.
      num = el('p', 'heroNum'); tira = el('div', 'jgTira'); tira.setAttribute('role', 'img');
      const marca = el('div', 'box jgMarca'); marca.append(num, tira, count);
      root.append(el('p', 'hint', 'Uno distinto cada semana, para los dos.'), box, marca);
      vacio = el('p', 'empty', 'Aún no hay retos cumplidos.'); root.append(vacio);
    },
    render() {
      const w = weekKey(), mine = delReto(), cur = mine.find(p => p.title === w);
      let ri = idx(w) % RETOS.length; while (RETOS_RETIRADOS.has(ri)) ri = (ri + 1) % RETOS.length;
      q.textContent = RETOS[ri];
      btn.hidden = !!cur; done.hidden = !cur; box.classList.toggle('hecho', !!cur); done.textContent = cur ? '✓ Cumplido el ' + nice(cur.done_on || w) + (cur.user_id !== ME() ? ' (lo marcó ' + C.nameOf(cur.user_id) + ')' : '') : '';
      const weeks = new Set(mine.map(p => p.title)); let k = 0, d = new Date(+w.slice(0, 4), +w.slice(5, 7) - 1, +w.slice(8, 10));
      if (!weeks.has(w)) d.setDate(d.getDate() - 7);
      while (weeks.has(dstr(d))) { k++; d.setDate(d.getDate() - 7); }
      const ult = [...Array(8)].map((_, n) => { const x = new Date(+w.slice(0, 4), +w.slice(5, 7) - 1, +w.slice(8, 10) - 7 * (7 - n)); return weeks.has(dstr(x)); });
      tira.replaceChildren(...ult.map((si, n) => { const m = el('span', (si ? 'si' : '') + (n === 7 ? ' hoy' : '')); if (si) m.append(ico('i-check')); return m; }));
      tira.setAttribute('aria-label', 'Últimas 8 semanas: ' + ult.filter(Boolean).length + ' con reto cumplido');
      tira.parentNode.hidden = !mine.length;
      num.replaceChildren(el('b', null, String(mine.length)), document.createTextNode(mine.length === 1 ? ' reto cumplido' : ' retos cumplidos')); num.hidden = !mine.length;
      vacio.hidden = !!mine.length;
      count.textContent = (k >= 2 ? 'Llevan ' + k + ' semanas seguidas · ' : '') + 'Retos cumplidos en total: ' + mine.length;
      count.hidden = k < 2;
      if (cur && cur.user_id === ME()) done.append(' ', undoLink(() => borrar('plans', d => d.eq('id', cur.id))));
    },
  };
})());

// ---------- Cápsula del tiempo: una carta que se abre en su próximo aniversario ----------
FEATURES.push((() => {
  let when, ta, btn;
  const target = () => {
    const t = today(), sd = S.couple.start_date; let y = +t.slice(0, 4);
    // Aniversario del 29 de febrero en años que no son bisiestos: se abre el 28 (no el 1 de marzo).
    const at = yy => { const m = +sd.slice(5, 7), dd = +sd.slice(8, 10), bis = (yy % 4 === 0 && yy % 100 !== 0) || yy % 400 === 0; return dstr(new Date(yy, m - 1, m === 2 && dd === 29 && !bis ? 28 : dd)); };
    if (at(y) <= t) y++;
    const o = at(y); return new Date(+o.slice(0, 4), +o.slice(5, 7) - 1, +o.slice(8, 10));
  };
  return {
    id: 'capsula', title: 'Cápsula del tiempo', icon: 'i-hourglass', tables: [],
    async load() { return true; },
    build(root) {
      when = el('p', 'hint'); ta = el('textarea'); ta.rows = 6; ta.maxLength = 4000; ta.placeholder = 'Para cuando la abramos…'; ta.setAttribute('aria-label', 'Texto de la cápsula');
      btn = el('button', 'primary', 'Guardar cápsula'); btn.type = 'button';
      btn.onclick = () => C.busy(btn, async () => {
        const body = ta.value.trim(), p = C.partner(); if (!body || !p) { C.toast(p ? 'Escribe algo primero' : 'Falta tu pareja'); return; }
        if (!S.couple.start_date) { C.toast('Pon su fecha en Ajustes primero'); return; }
        const d = target(), open_at = dstr(d) + 'T09:00:00-06:00';
        if (!confirm('Se guarda cerrada hasta el ' + C.fmtDay(d) + ' y ya no podrás cambiarla. ¿Guardar?')) return;
        const { error } = await insertRow('letters', { to_user: p.user_id, kind: 'carta', title: 'Cápsula del tiempo', body, open_at });
        if (error) fail(error); else { ta.value = ''; C.toast('Cápsula guardada', 'i-hourglass'); C.refreshSoon(); }
      });
      root.append(when, ta, btn, el('p', 'hint', 'Va a Cartas como una carta cerrada para tu pareja.'));
    },
    render() { if (!S.couple.start_date) { when.textContent = 'Pon su fecha en Ajustes para saber cuándo se abre.'; return; } when.textContent = 'Se abrirá el ' + C.fmtDay(target()) + ', su próximo aniversario.'; },
  };
})());

// ---------- Esto o aquello ----------
FEATURES.push((() => {
  let list, score, ultimo = null, histAbierto = false;
  const mio = (rows, i) => rows.find(r => r.user_id === ME() && r.idx === i);
  return {
    id: 'esto', title: 'Esto o aquello', icon: 'i-swap', tables: ['choices'],
    estado(rows) { const t = semanaPares().idx, n = t.filter(i => mio(rows, i)).length; return n === t.length ? 'Listo por esta semana' : 'Par ' + (n + 1) + ' de ' + t.length; },
    async load() {
      const r = await sb.from('choices').select('user_id,idx,pick').eq('couple_id', S.me.couple_id);
      return r.error ? bad(r.error) : r.data || [];
    },
    build(root) { score = el('div'); list = el('div'); root.append(el('p', 'hint', 'Cada lunes llegan pares nuevos. Lo que eligió tu pareja se ve cuando tú ya elegiste; todo queda guardado.'), list, score); },
    render(rows) {
      const pn = (C.partner() || {}).name || 'Tu pareja', both = [];
      const mine = i => mio(rows, i), theirs = i => rows.find(r => r.user_id !== ME() && r.idx === i);
      const pick = async (i, k, b) => {
        const card = b.closest('.estoCard'); if (card.classList.contains('going')) return;
        b.classList.add('chosen'); card.classList.add('going'); const { error } = await insertRow('choices', { idx: i, pick: k });
        if (error && error.code !== '23505') { card.classList.remove('going'); needs(error); } else C.refreshSoon();
      };
      // Los pares de esta semana, uno a la vez: primero los que tu pareja ya contestó (ves el resultado al momento).
      const wk = semanaPares(), semana = wk.idx;
      const open = semana.filter(i => !mine(i)).sort((x, y) => (theirs(y) ? 1 : 0) - (theirs(x) ? 1 : 0));
      const done = semana.length - open.length, kids = [];
      if (open.length) {
        const i = open[0], card = el('div', 'estoCard glass');
        // Entra con movimiento solo cuando pasas al siguiente par, no en actualizaciones en vivo.
        if (ultimo !== null && ultimo !== i) card.classList.add('jgNuevo');
        ultimo = i;
        const pasos = el('div', 'jgPasos'); pasos.setAttribute('aria-hidden', 'true');
        semana.forEach((_, n) => pasos.append(el('i', n < done ? 'si' : n === done ? 'hoy' : ''))); card.append(pasos);
        card.append(el('p', 'estoN', 'Esta semana · par ' + (done + 1) + ' de ' + semana.length + (theirs(i) ? ' · ' + pn + ' ya eligió' : '')));
        const opts = el('div', 'estoOpts');
        PARES[i].forEach((txt, k) => { const b = el('button', 'estoOpt', txt); b.type = 'button'; b.onclick = () => pick(i, k, b); opts.append(b); if (!k) opts.append(el('span', 'estoO', 'o')); });
        card.append(opts); kids.push(card);
      } else {
        const lunes = new Date(wk.lunes); lunes.setDate(lunes.getDate() + 7);
        // Día del mes del lunes siguiente; con nombre del mes solo si cambia respecto al lunes de esta semana (p. ej. 31 dic → 4 de enero).
        const cuando = lunes.getMonth() === wk.lunes.getMonth() ? lunes.getDate() : lunes.getDate() + ' de ' + lunes.toLocaleDateString('es-MX', { month: 'long' });
        ultimo = null;
        kids.push(el('p', 'estoN jgListo', '¡Listo por esta semana! Los siguientes pares llegan el lunes ' + cuando + '.'));
        const res = el('ul', 'list');
        for (const i of semana) {
          const m = mine(i), t = theirs(i), li = el('li', 'estoDone'); li.append(el('b', null, PARES[i][m.pick]));
          li.append(el('small', t && t.pick === m.pick ? 'same' : null, !t ? 'Esperando a ' + pn : t.pick === m.pick ? 'Coinciden' : pn + ': ' + PARES[i][t.pick]));
          res.append(li);
        }
        kids.push(res);
      }
      const hist = PARES.map((pair, i) => [pair, i, mine(i), theirs(i)]).filter(x => x[2] && !(semana.includes(x[1]) && !open.length)).reverse().map(([pair, i, m, t]) => {
        const li = el('li', 'estoDone'); li.append(el('b', null, pair[m.pick]));
        if (t) { const same = m.pick === t.pick; li.append(el('small', same ? 'same' : null, same ? 'Coinciden' : pn + ': ' + pair[t.pick])); }
        else li.append(el('small', null, 'Esperando a ' + pn));
        return li;
      });
      if (hist.length) { const d = el('details', 'secBox estoHist'); d.open = histAbierto; d.ontoggle = () => { histAbierto = d.open; }; const ul = el('ul', 'list'); d.append(el('summary', null, 'Ya contestados (' + hist.length + ')')); ul.append(...hist); d.append(ul); kids.push(d); }
      list.replaceChildren(...kids);
      PARES.forEach((_, i) => { const m = mine(i), t = theirs(i); if (m && t && m.pick === t.pick) both.push(i); });
      const answered = PARES.filter((_, i) => mine(i) && theirs(i)).length;
      const txt = !answered ? 'Contesten algunos pares para ver sus coincidencias.' : both.length === answered ? '¡Coinciden en todo lo que han contestado!' : 'Coincidencias: ' + both.length + ' de ' + answered + ' contestadas por los dos';
      score.replaceChildren(answered ? medidor(txt, both.length, answered) : el('p', 'hint', txt));
    },
  };
})());

// ---------- ¿Cuánto me conoces? ----------
FEATURES.push((() => {
  let mineBox, guessBox, score, qIn, aIn, sugBox, sugK = 0, resAbierto = false, recien = null;
  // Pregunta sugerida: una de la lista que aún no has contestado; "Otra" pasa a la siguiente.
  const sugerida = mine => {
    const usadas = new Set(mine.map(x => x.question)), libres = QUIZ.filter((t, i) => !usadas.has(t) && !QUIZ_RETIRADOS.has(i));
    if (!libres.length) return el('p', 'hint', 'Ya contestaste todas las preguntas sugeridas. Escribe las tuyas.');
    const q = libres[sugK % libres.length], box = el('form', 'box quizSug'), i = el('input');
    i.type = 'text'; i.maxLength = 100; i.placeholder = 'Tu respuesta'; i.setAttribute('aria-label', 'Respuesta a: ' + q); i.required = true;
    const save = el('button', 'primary small', 'Guardar'); save.type = 'submit';
    const otra = el('button', 'primary ghost small', 'Otra'); otra.type = 'button';
    otra.onclick = () => { sugK++; sugBox.replaceChildren(sugerida(mine)); sugBox.querySelector('input').focus(); };
    const row = el('div', 'row'), top = el('div', 'jgTop'); row.append(i, save);
    const total = QUIZ.length - QUIZ_RETIRADOS.size;
    top.append(el('p', 'estoN', 'Sugerida · ' + (total - libres.length) + ' de ' + total + ' contestadas'), otra);
    box.append(top, el('p', 'q', q), row);
    box.onsubmit = async e => {
      e.preventDefault(); if (!i.value.trim()) { C.toast('Escribe tu respuesta'); return; }
      await C.busy(save, async () => {
        const { data, error } = await insertRow('quiz_q', { question: q }).select('id').single();
        if (error) { needs(error); return; }
        const r = await insertRow('quiz_a', { quiz_id: data.id, answer: i.value.trim() });
        if (r.error) { await sb.from('quiz_q').delete().eq('id', data.id); needs(r.error); return; }
        i.value = ''; C.toast('Pregunta guardada', 'i-check'); C.refreshSoon();
      });
    };
    return box;
  };
  return {
    id: 'quiz', title: '¿Cuánto me conoces?', icon: 'i-help', tables: ['quiz_q', 'quiz_a', 'quiz_guess'],
    estado({ q, g }) { const n = q.filter(x => x.user_id !== ME() && !g.some(y => y.quiz_id === x.id && y.user_id === ME() && y.ok != null)).length; return n ? n + ' por adivinar' : 'Al día'; },
    async load() {
      const cid = S.me.couple_id;
      const [q, a, g] = await Promise.all([sb.from('quiz_q').select('*').eq('couple_id', cid).order('id', { ascending: false }).limit(200),
        sb.from('quiz_a').select('*').eq('couple_id', cid), sb.from('quiz_guess').select('*').eq('couple_id', cid)]);
      return q.error || a.error || g.error ? bad(q.error || a.error || g.error) : { q: q.data || [], a: a.data || [], g: g.data || [] };
    },
    build(root) {
      root.append(el('p', 'hint', 'Escribe preguntas sobre ti con su respuesta. Tu pareja intenta adivinar y luego ve la correcta.'));
      const f = el('form'); qIn = el('input'); aIn = el('input');
      for (const [i, ph, m] of [[qIn, 'Una pregunta sobre ti (¿Mi color favorito?)', 100], [aIn, 'La respuesta correcta', 100]]) { i.type = 'text'; i.maxLength = m; i.placeholder = ph; i.setAttribute('aria-label', ph); i.required = true; }
      const b = el('button', 'primary', 'Agregar pregunta'); b.type = 'submit'; f.append(qIn, aIn, b);
      f.onsubmit = async e => {
        e.preventDefault();
        if (!qIn.value.trim() || !aIn.value.trim()) { C.toast('Escribe la pregunta y la respuesta'); return; }
        await C.busy(b, async () => {
          const { data, error } = await insertRow('quiz_q', { question: qIn.value.trim() }).select('id').single();
          if (error) { needs(error); return; }
          const r = await insertRow('quiz_a', { quiz_id: data.id, answer: aIn.value.trim() });
          if (r.error) { await sb.from('quiz_q').delete().eq('id', data.id); needs(r.error); return; }
          qIn.value = aIn.value = ''; C.toast('Pregunta agregada', 'i-check'); C.refreshSoon();
        });
      };
      score = el('div'); guessBox = el('div'); mineBox = el('div'); sugBox = el('div');
      const add = el('details', 'secBox quizAdd'); add.append(el('summary', null, 'Escribir mi propia pregunta'), f);
      root.append(sub('Para adivinar'), score, guessBox, sub('Preguntas sobre ti'), sugBox, add, sub('Mis preguntas'), mineBox);
    },
    render({ q, a, g }) {
      const pn = (C.partner() || {}).name || 'Tu pareja';
      const theirs = q.filter(x => x.user_id !== ME()), mine = q.filter(x => x.user_id === ME());
      const myG = id => g.find(x => x.quiz_id === id && x.user_id === ME()), ans = id => (a.find(x => x.quiz_id === id) || {}).answer;
      const ok = theirs.filter(x => (myG(x.id) || {}).ok === true).length, done = theirs.filter(x => (myG(x.id) || {}).ok != null).length;
      score.replaceChildren(...(done ? [medidor('Aciertos: ' + ok + ' de ' + done, ok, done)] : []));
      // Primero lo que falta; de lo resuelto se ven 3 (la recién marcada al frente) y el resto se pliega.
      const resuelta = x => (myG(x.id) || {}).ok != null;
      const faltan = theirs.filter(x => !resuelta(x)), listas = theirs.filter(resuelta).sort((x, y) => (y.id === recien) - (x.id === recien));
      const fila = x => {
        const row = el('div', 'box jgQ'), mg = myG(x.id); row.append(el('p', 'q', x.question));
        if (!mg) {
          const f = el('form', 'row'), i = el('input'); i.type = 'text'; i.maxLength = 100; i.placeholder = 'Tu respuesta'; i.setAttribute('aria-label', 'Tu respuesta'); i.required = true;
          const b = el('button', 'primary small', 'Adivinar'); b.type = 'submit'; f.append(i, b);
          f.onsubmit = async e => { e.preventDefault(); if (!i.value.trim()) { C.toast('Escribe tu respuesta'); return; } await C.busy(b, async () => { const { error } = await insertRow('quiz_guess', { quiz_id: x.id, guess: i.value.trim() }); if (error && error.code !== '23505') needs(error); else { i.value = ''; C.refreshSoon(); } }); };
          row.append(f);
        } else {
          row.append(el('p', 'hint', 'Tú dijiste: ' + mg.guess), el('p', null, 'Respuesta: ' + (ans(x.id) || '…')));
          if (mg.ok == null) {
            const seg = el('div', 'row quizMark');
            for (const [v, t] of [[true, '✓ Acerté'], [false, '✗ No acerté']]) { const b = el('button', 'primary ghost small', t); b.type = 'button'; b.onclick = async () => { const { error } = await sb.from('quiz_guess').update({ ok: v }).eq('quiz_id', x.id).eq('user_id', ME()); if (error) fail(error); else { recien = x.id; C.refreshSoon(); } }; seg.append(b); }
            row.append(seg);
          } else { row.append(el('p', 'jgSello', mg.ok ? '✓ ¡Acertaste!' : '✗ Esta vez no')); row.classList.add(mg.ok ? 'hit' : 'miss'); }
        }
        return row;
      };
      guessBox.replaceChildren(...[...faltan, ...listas.slice(0, 3)].map(fila));
      if (listas.length > 3) { const d = el('details', 'secBox'); d.open = resAbierto; d.ontoggle = () => { resAbierto = d.open; }; d.append(el('summary', null, 'Ya resueltas (' + (listas.length - 3) + ')'), ...listas.slice(3).map(fila)); guessBox.append(d); }
      if (!theirs.length) guessBox.append(el('p', 'hint', pn + ' aún no escribe preguntas.'));
      mineBox.replaceChildren(...mine.map(x => {
        const gs = g.find(y => y.quiz_id === x.id && y.user_id !== ME());
        const t = el('div', null, x.question); t.append(el('small', null, 'Respuesta: ' + (ans(x.id) || '') + (gs ? ' · ' + pn + ' dijo: ' + gs.guess + (gs.ok == null ? '' : gs.ok ? ' ✓' : ' ✗') : ' · sin adivinar')));
        return ul(li(t, xBtn('Quitar pregunta: ' + x.question, async () => { if (!confirm('¿Quitar esta pregunta? También se borra lo que adivinó ' + pn + '.')) return; const { error } = await sb.from('quiz_q').delete().eq('id', x.id); if (error) fail(error); else C.refreshSoon(); })));
      }));
      if (!mine.length) mineBox.append(el('p', 'hint', 'Aún no escribes preguntas.'));
      // No rehacer la sugerencia mientras escribes la respuesta (llegan cambios en vivo).
      if (!sugBox.querySelector('input')?.value) sugBox.replaceChildren(sugerida(mine));
    },
  };
})());

// ---------- Meta de ahorro ----------
FEATURES.push((() => {
  let box;
  const abiertas = new Set();
  const sumar = rows => rows.reduce((s, y) => s + Math.round(y.amount * 100), 0) / 100;
  const numIn = ph => { const i = el('input'); i.type = 'text'; i.inputMode = 'decimal'; i.autocomplete = 'off'; i.placeholder = ph; i.setAttribute('aria-label', ph); i.required = true; return i; };
  return {
    id: 'ahorro', title: 'Meta de ahorro', icon: 'i-target', tables: ['goals', 'goal_adds'],
    async load() {
      const cid = S.me.couple_id, [g, a] = await Promise.all([sb.from('goals').select('*').eq('couple_id', cid).order('id'), sb.from('goal_adds').select('*').eq('couple_id', cid)]);
      return g.error || a.error ? bad(g.error || a.error) : { g: g.data || [], a: a.data || [] };
    },
    build(root) {
      root.append(el('p', 'hint', 'Una meta compartida: cada quien anota lo que aporta y los dos ven el avance.'));
      const f = el('form'), n = el('input'), t = numIn('Cuánto quieren juntar ($)'); n.type = 'text'; n.maxLength = 60; n.placeholder = 'Viaje, regalo, fondo de emergencia…'; n.setAttribute('aria-label', 'Nombre de la meta'); n.required = true;
      const b = el('button', 'primary', 'Crear meta'); b.type = 'submit'; f.append(n, t, b);
      f.onsubmit = async e => {
        e.preventDefault(); const target = parseMoney(t.value);
        if (!target) { C.toast(MONEY_HELP); return; }
        if (target >= 1e7) { C.toast('La meta es demasiado grande'); return; }
        if (!n.value.trim()) { C.toast('Ponle nombre a la meta'); return; }
        await C.busy(b, async () => { const { error } = await insertRow('goals', { title: n.value.trim(), target }); if (error) needs(error); else { n.value = t.value = ''; C.refreshSoon(); } });
      };
      box = el('div'); root.append(f, box);
    },
    render({ g, a }) {
      box.replaceChildren(...g.map(x => {
        const adds = a.filter(y => y.goal_id === x.id).sort((p, q) => q.id - p.id), got = sumar(adds), pct = Math.min(100, Math.round(got / x.target * 100));
        const card = el('div', 'box'), bar = el('div', 'bar'), fill = el('i'); fill.style.transform = 'scaleX(' + pct / 100 + ')'; if (got >= x.target) bar.classList.add('full'); bar.append(fill); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', pct + '% de la meta');
        const who = [S.me, C.partner()].filter(Boolean).map(m => (m.user_id === ME() ? 'Tú' : m.name) + ' ' + money(sumar(adds.filter(y => y.user_id === m.user_id)))).join(' · ');
        const head = el('div', 'goalHead'); head.append(el('b', null, x.title));
        // Solo quien la creó puede borrarla (la base no deja a la otra persona).
        if (x.user_id === ME()) head.append(xBtn('Quitar meta ' + x.title, async () => { if (!confirm('¿Quitar esta meta? También se borran todos sus aportes.')) return; await borrar('goals', d => d.eq('id', x.id)); }));
        card.append(head, bar, el('p', 'hint', money(got) + ' de ' + money(x.target) + ' (' + pct + '%)' + (got >= x.target ? ' · ¡Meta cumplida!' : ' · faltan ' + money((Math.round(x.target * 100) - Math.round(got * 100)) / 100))), el('p', 'hint', who));
        const f = el('form', 'row'), i = numIn('Aportar $'), b = el('button', 'primary ghost small', 'Aportar'); b.type = 'submit'; f.append(i, b);
        f.onsubmit = async e => { e.preventDefault(); const v = parseMoney(i.value); if (!v) { C.toast(MONEY_HELP); return; } if (v >= 1e6) { C.toast('El aporte es demasiado grande'); return; } await C.busy(b, async () => { const { error } = await insertRow('goal_adds', { goal_id: x.id, amount: v }); if (error) needs(error); else { i.value = ''; C.toast('Aporte guardado', 'i-check'); C.refreshSoon(); } }); };
        card.append(f);
        if (adds.length) {
          const det = el('details', 'secBox'), u = el('ul', 'list'); det.open = abiertas.has(x.id);
          det.ontoggle = () => det.open ? abiertas.add(x.id) : abiertas.delete(x.id);
          det.append(el('summary', null, 'Aportes (' + adds.length + ')'), u);
          u.append(...adds.slice(0, 20).map(y => {
            const t = el('div', null, money(+y.amount)); t.append(el('small', null, (y.user_id === ME() ? 'Tú' : C.nameOf(y.user_id)) + (y.created_at ? ' · ' + C.ago(y.created_at) : '')));
            const r = li(t);
            if (y.user_id === ME()) r.append(xBtn('Borrar aporte de ' + money(+y.amount), async () => { if (!confirm('¿Borrar este aporte de ' + money(+y.amount) + '?')) return; await borrar('goal_adds', d => d.eq('id', y.id)); }));
            return r;
          }));
          card.append(det);
        }
        return card;
      }));
      if (!g.length) box.append(el('p', 'hint', 'Aún no hay metas. Creen una arriba: un viaje, un regalo, un fondo.'));
    },
  };
})());

// ---------- Mensajes de voz (hasta 30 s) ----------
FEATURES.push((() => {
  const MAX = 30, MIMES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  let starting = false, discard = false, rec, chunks, stream, timer, t0, blob, mime, preview, recBtn, status, sendRow, list, player, prevUrl;
  const canRec = () => !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const stopTracks = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
  const reset = () => { clearInterval(timer); blob = null; if (prevUrl) URL.revokeObjectURL(prevUrl); prevUrl = null; preview.removeAttribute('src'); preview.hidden = true; sendRow.hidden = true; label(recBtn, 'i-mic', 'Grabar'); recBtn.hidden = false; status.textContent = ''; };
  const stop = () => { if (rec && rec.state === 'recording') rec.stop(); };
  // Cerrar la hoja o salir de la app apaga el micrófono y descarta lo grabado.
  const cancel = () => { if (starting) discard = true; if (rec && rec.state === 'recording') { discard = true; rec.stop(); stopTracks(); } };
  const visible = () => { const p = $('p-voz'), o = $('overlay'); return p.classList.contains('on') && o.classList.contains('open'); };
  async function start() {
    if (starting) return;
    starting = true; discard = false; recBtn.disabled = true;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) {
      // Distinto según la causa: sin micrófono, ocupado por otra app o sin permiso.
      const n = e && e.name;
      C.toast(n === 'NotFoundError' ? 'No encontramos un micrófono en este equipo' : n === 'NotReadableError' ? 'El micrófono está ocupado por otra app' : 'Permite el micrófono para grabar');
      return;
    }
    finally { starting = false; recBtn.disabled = false; }
    if (discard || !visible()) { stopTracks(); return; }
    mime = MIMES.find(m => MediaRecorder.isTypeSupported(m)) || '';
    chunks = [];
    // Si el navegador no deja grabar, se suelta el micrófono (si no, queda encendido).
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 }); }
    catch { stopTracks(); C.toast('Este navegador no puede grabar audio'); return; }
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      clearInterval(timer); stopTracks();
      if (discard) { discard = false; reset(); return; }
      // Si se detuvo antes de tener audio, no hay nada que enviar.
      if (!chunks.length) { reset(); C.toast('No alcanzó a grabar nada, intenta de nuevo'); return; }
      const secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
      blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }); blob.secs = Math.min(secs, 31);
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      prevUrl = URL.createObjectURL(blob); preview.src = prevUrl; preview.hidden = false; sendRow.hidden = false; recBtn.hidden = true; status.textContent = blob.secs + ' s';
    };
    try { t0 = Date.now(); rec.start(); }
    catch { stopTracks(); C.toast('No se pudo empezar a grabar'); return; }
    label(recBtn, 'i-stop', 'Detener'); status.textContent = '0 s';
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
    C.notify('Te dejó un mensaje de voz 🎙️', 'voz'); C.toast('Enviado', 'i-mic'); reset(); C.refreshSoon();
  }
  return {
    id: 'voz', title: 'Mensajes de voz', icon: 'i-mic', tables: ['voices'],
    async load() {
      const r = await sb.from('voices').select('*').eq('couple_id', S.me.couple_id).order('id', { ascending: false }).limit(30);
      return r.error ? bad(r.error) : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Graba hasta 30 segundos. Solo ustedes dos pueden escucharlo.'));
      const box = el('div', 'box voiceBox'); recBtn = el('button', 'primary recBtn'); label(recBtn, 'i-mic', 'Grabar'); recBtn.type = 'button'; status = el('p', 'hint cdoLine');
      preview = el('audio'); preview.controls = true; preview.hidden = true; preview.className = 'voiceAudio';
      sendRow = el('div', 'row'); sendRow.hidden = true;
      const ok = el('button', 'primary small', 'Enviar'), no = el('button', 'primary ghost small', 'Descartar'); ok.type = no.type = 'button';
      ok.onclick = () => C.busy(ok, () => send(ok)); no.onclick = reset; sendRow.append(ok, no);
      recBtn.onclick = () => { if (rec && rec.state === 'recording') stop(); else start(); };
      const watch = new MutationObserver(() => { if (!visible()) { cancel(); if (player) player.pause(); } });
      watch.observe($('overlay'), { attributes: true }); watch.observe($('p-voz'), { attributes: true });
      document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
      if (!canRec()) { recBtn.hidden = true; status.textContent = 'Este navegador no puede grabar audio.'; }
      box.append(recBtn, status, preview, sendRow);
      player = el('audio'); player.className = 'voiceAudio'; player.controls = true; player.hidden = true;
      list = el('ul', 'list voiceList'); root.append(box, sub('Mensajes'), player, list);
    },
    render(rows) {
      list.replaceChildren(...rows.map(v => {
        const play = el('button', 'voicePlay'); play.type = 'button'; play.append(ico('i-play')); play.setAttribute('aria-label', 'Escuchar mensaje de ' + C.nameOf(v.user_id) + ', ' + v.secs + ' segundos, ' + C.ago(v.created_at));
        play.onclick = async () => {
          const { data, error } = await sb.storage.from('voz').createSignedUrl(v.path, 300);
          if (error || !data) { fail(error || 'No se pudo cargar'); return; }
          player.src = data.signedUrl; player.hidden = false; player.play().catch(() => {});
        };
        const t = el('div', 't', (v.user_id === ME() ? 'Tú' : C.nameOf(v.user_id)) + ' · ' + v.secs + ' s'); t.append(el('small', null, C.ago(v.created_at)));
        const l = li(play, t);
        if (v.user_id === ME()) l.append(xBtn('Borrar mensaje', async () => {
          if (!confirm('¿Borrar este mensaje de voz?')) return;
          // Primero la fila: si falla, el audio sigue completo.
          const { error } = await sb.from('voices').delete().eq('id', v.id); if (error) { fail(error); return; }
          await sb.storage.from('voz').remove([v.path]); C.refreshSoon();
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
  const ESTADO = { disponible: 'Disponible', canjeado: 'Canjeado: falta cumplirlo', cumplido: 'Cumplido' };
  return {
    id: 'vales', title: 'Vales', icon: 'i-ticket', tables: ['vouchers'],
    async load() {
      const r = await sb.from('vouchers').select('*').eq('couple_id', S.me.couple_id).order('created_at', { ascending: false }).limit(200);
      return r.error ? bad(r.error) : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Regálale a tu pareja un vale por algo: un masaje, elegir la película, una cena. Lo canjea con un toque y tú lo cumples.'));
      form = formRow('Vale por…', 100, 'Regalar', async text => {
        const p = C.partner(); if (!p) { C.toast('Falta tu pareja'); return false; }
        const { error } = await insertRow('vouchers', { to_user: p.user_id, text });
        if (error) { needs(error); return false; }
        C.notify('Te regaló algo 🎁', 'vale'); C.toast('Vale regalado', 'i-gift'); return true;
      });
      mine = el('div'); theirs = el('div');
      root.append(form, sub('Para ti'), mine, sub('Los que regalaste'), theirs);
    },
    render(rows) {
      const pn = (C.partner() || {}).name || 'Tu pareja';
      const upd = (v, status, msg) => later('vale-' + v.id, msg, async () => {
        const { error } = await sb.from('vouchers').update({ status }).eq('id', v.id);
        if (error) fail(error); else if (status === 'canjeado') C.notify('Canjeó un vale 🎁', 'vale');
      }, () => this.render(rows));
      const row = (v0, who) => {
        // Mientras se puede deshacer, se muestra ya con el estado nuevo.
        const v = isPending('vale-' + v0.id) ? { ...v0, status: v0.status === 'disponible' ? 'canjeado' : 'cumplido', wait: true } : v0;
        const t = el('div', null, v.text); t.append(el('small', null, ESTADO[v.status] + (who ? ' · de ' + who : '')));
        const l = li(t); l.className = 'valeLi';
        if (v.to_user === ME() && v.status === 'disponible' && !v.wait) { const b = el('button', 'primary small', 'Canjear'); b.type = 'button'; b.onclick = () => upd(v, 'canjeado', 'Vale canjeado'); l.append(b); }
        else if (v.user_id === ME() && v.status === 'canjeado' && !v.wait) { const b = el('button', 'primary small', 'Ya lo cumplí'); b.type = 'button'; b.onclick = () => upd(v, 'cumplido', 'Vale cumplido'); l.append(b); }
        if (v.user_id === ME()) l.append(xBtn('Borrar vale: ' + v.text, async () => { if (!confirm('¿Borrar este vale?')) return; const { error } = await sb.from('vouchers').delete().eq('id', v.id); if (error) fail(error); else C.refreshSoon(); }));
        return l;
      };
      const a = rows.filter(v => v.to_user === ME()), b = rows.filter(v => v.user_id === ME());
      mine.replaceChildren(ul(...a.map(v => row(v, pn))));
      theirs.replaceChildren(ul(...b.map(v => row(v))));
      if (!a.length) mine.firstChild.append(el('li', 'none', 'Aún no tienes vales de ' + pn + '.'));
      if (!b.length) theirs.firstChild.append(el('li', 'none' + (a.length ? '' : ' plain'), 'Aún no has regalado ninguno.'));
    },
  };
})());

// ---------- Bitácora de paseos (schema7.sql) ----------
FEATURES.push((() => {
  let count, list, place, note, when, stars = 0, starBtns = [], btn, form;
  const paint = () => starBtns.forEach((b, i) => b.setAttribute('aria-pressed', i < stars));
  return {
    id: 'paseos', title: 'Bitácora de paseos', icon: 'i-steps', tables: ['walks'],
    async load() {
      const r = await sb.from('walks').select('*').eq('couple_id', S.me.couple_id).order('day', { ascending: false }).order('id', { ascending: false }).limit(500);
      return r.error ? bad(r.error) : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Anoten a dónde salieron juntos: lugar, cómo les fue y una nota. Con el tiempo es su historia de citas.'));
      count = el('p', 'q center heroNum');
      form = el('form'); place = el('input'); place.type = 'text'; place.maxLength = 80; place.placeholder = 'Lugar (café, parque, restaurante…)'; place.setAttribute('aria-label', 'Lugar'); place.required = true;
      note = el('input'); note.type = 'text'; note.maxLength = 200; note.placeholder = 'Nota (opcional)'; note.setAttribute('aria-label', 'Nota');
      when = el('input'); when.type = 'date'; when.max = today(); when.onfocus = () => { when.max = today(); }; when.id = 'walkDay'; const whenL = el('label', null, '¿Qué día fue? (vacío = hoy)'); whenL.htmlFor = 'walkDay';
      const sr = el('div', 'row stars'); sr.setAttribute('role', 'group'); sr.setAttribute('aria-label', 'Calificación');
      for (let i = 1; i <= 5; i++) { const b = el('button', 'star'); b.append(ico('i-star')); b.type = 'button'; b.setAttribute('aria-label', i + (i === 1 ? ' estrella' : ' estrellas')); b.onclick = () => { stars = stars === i ? 0 : i; paint(); }; starBtns.push(b); sr.append(b); }
      btn = el('button', 'primary', 'Guardar paseo'); btn.type = 'submit';
      form.append(place, note, whenL, when, sr, btn);
      form.onsubmit = async e => {
        e.preventDefault(); const p = place.value.trim(); if (!p) { C.toast('Escribe a dónde fueron'); return; }
        await C.busy(btn, async () => {
          const t = today(), row = { day: when.value && when.value <= t ? when.value : t, place: p }; if (note.value.trim()) row.note = note.value.trim(); if (stars) row.stars = stars;
          const { error } = await insertRow('walks', row);
          if (error) { needs(error); return; }
          place.value = ''; note.value = ''; when.value = ''; stars = 0; paint(); C.toast('Paseo guardado', 'i-flower'); C.refreshSoon();
        });
      };
      list = el('ul', 'list'); root.append(count, form, sub('Sus paseos'), list); paint();
    },
    render(rows) {
      const y = today().slice(0, 4), n = rows.filter(r => r.day.slice(0, 4) === y).length;
      if (n) count.replaceChildren(el('b', null, String(n)), document.createTextNode(' ' + (n === 1 ? 'paseo' : 'paseos') + ' juntos en ' + y)); else count.textContent = 'Todavía no hay paseos este año';
      list.replaceChildren(...rows.slice(0, 60).map(r => {
        const t = el('div', null, r.place); const sm = el('small', null, nice(r.day) + (r.day.slice(0, 4) !== y ? ' ' + r.day.slice(0, 4) : ''));
        if (r.stars) sm.append(' · ', el('span', 'starsTxt', '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars)));
        if (r.note) sm.append(' · ' + r.note);
        t.append(sm);
        const l = li(t);
        if (r.user_id === ME()) l.append(xBtn('Borrar paseo: ' + r.place, async () => { if (!confirm('¿Borrar este paseo?')) return; const { error } = await sb.from('walks').delete().eq('id', r.id); if (error) fail(error); else C.refreshSoon(); }));
        return l;
      }));
      if (!rows.length) list.append(el('li', 'none', 'Aún no hay paseos. ¡Anoten el primero!'));
      else if (rows.length > 60) list.append(el('li', 'none', 'Y ' + (rows.length - 60) + ' paseos más antiguos.'));
    },
  };
})());

// ---------- Caja de consuelo (schema7.sql) ----------
FEATURES.push((() => {
  let pick, mine, theirs, need;
  return {
    id: 'consuelo', title: 'Caja de consuelo', icon: 'i-box', tables: ['comfort_items'],
    async load() {
      const r = await sb.from('comfort_items').select('*').eq('couple_id', S.me.couple_id).order('created_at', { ascending: false }).limit(300);
      return r.error ? bad(r.error) : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Anota lo que te anima en un mal día: una canción, una comida, un plan. Tu pareja lo ve y sabe cómo ayudarte.'));
      const form = formRow('Me anima…', 200, 'Guardar', async text => {
        const { error } = await insertRow('comfort_items', { text });
        if (error) { needs(error); return false; }
        C.toast('Guardado en tu caja', 'i-heart'); return true;
      });
      form.querySelector('button').classList.add('ghost');
      need = el('button', 'primary', 'Lo necesito'); need.type = 'button'; pick = el('p', 'q center');
      mine = el('div'); theirs = el('div');
      root.append(form, need, pick, sub('Tu caja'), mine, theirs);
    },
    render(rows) {
      const pn = (C.partner() || {}).name || 'Tu pareja', a = rows.filter(r => r.user_id === ME()), b = rows.filter(r => r.user_id !== ME());
      need.disabled = !a.length;
      need.onclick = () => { const o = a.filter(r => r.text !== pick.textContent), l = o.length ? o : a; pick.textContent = l[Math.floor(Math.random() * l.length)].text; };
      if (!a.some(r => r.text === pick.textContent)) pick.textContent = '';
      const none = t => el('li', 'none', t);
      mine.replaceChildren(ul(...a.map(r => { const l = li(el('div', null, r.text)); l.append(xBtn('Quitar de la caja: ' + r.text, async () => { if (!confirm('¿Quitar "' + r.text + '" de tu caja?')) return; const { error } = await sb.from('comfort_items').delete().eq('id', r.id); if (error) fail(error); else C.refreshSoon(); })); return l; })));
      if (!a.length) mine.firstChild.append(none('Tu caja está vacía. Agrega lo primero que te anima.'));
      theirs.replaceChildren(sub('Lo que anima a ' + pn), ul(...b.map(r => li(el('div', null, r.text)))));
      if (!b.length) theirs.lastChild.append(none(pn + ' aún no ha guardado nada.'));
    },
  };
})());

// ---------- Nuestro año (solo lectura; usa tablas que ya existen) ----------
FEATURES.push((() => {
  let card, btn, verNuevo = false, otro;
  const FRASES = [
    'Cada día contigo deja huella. Gracias por este año.',
    'Llenamos el año de pequeños momentos que valen oro.',
    'Lo que vivimos juntos se queda, y seguimos escribiéndolo.',
    'Gracias por estar, por reír y por elegirnos otra vez.',
    'Hay días que pesan menos porque los pasamos juntos.',
    'Este año también fue nuestro, y lo escribimos entre los dos.',
    'Cada paseo y cada vale cumplido cuenta.',
    'Lo bonito de este año fue tener con quién compartirlo.',
    'No fue un año perfecto, fue un año nuestro.',
    'Que el próximo tenga todavía más de nosotros.',
  ];
  // Pide una tabla de la pareja; si falta o falla devuelve null (la tarjeta omite ese número).
  // Solo se piden las filas del año (filtro en la primera columna) y por páginas: Supabase corta en 1000 por consulta.
  const pull = async (table, cols, cid, y) => {
    const col = cols.split(',')[0];
    const r = await todas(() => sb.from(table).select(cols).eq('couple_id', cid).gte(col, y + '-01-01').lt(col, (y + 1) + '-01-01').order(col), 20000);
    return r.error ? bad(r.error) : r.data || []; // tabla faltante = null; fallo de red = lanza
  };
  const ymd = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? [+m[1], +m[2], +m[3]] : null; };
  return {
    id: 'ano', title: 'Nuestro año', icon: 'i-sparkle', tables: [],
    async load() {
      const cid = S.me && S.me.couple_id, t = today(), enero = t.slice(5, 7) === '01', y = +t.slice(0, 4) - (enero && !verNuevo ? 1 : 0), yy = String(y);
      const inY = s => String(s || '').slice(0, 4) === yy;
      const [walks, moments, photos, letters, thanks, vouchers, places, cooks, racha] = await Promise.all([
        pull('walks', 'day', cid, y), pull('moments', 'date', cid, y), pull('photos', 'taken_on,private', cid, y),
        pull('letters', 'created_at,kind', cid, y), pull('thanks', 'day', cid, y), pull('vouchers', 'created_at,status', cid, y),
        pull('todo_places', 'done_on', cid, y), pull('recipe_cooks', 'day', cid, y),
        (async () => { try { const r = await sb.rpc('streak', { tz: TIME_ZONE }); return r.error ? null : +r.data || 0; } catch { return null; } })(),
      ]);
      const cnt = (arr, f) => (arr === null ? null : arr.filter(f).length);
      // Tiempo juntos desde couples.start_date; vacío o futuro → null (se omite).
      let meses = null, dias = null, futura = false;
      const st = ymd(S.couple && S.couple.start_date), now = ymd(t);
      if (st && now) {
        const a = Date.UTC(st[0], st[1] - 1, st[2]), b = Date.UTC(now[0], now[1] - 1, now[2]);
        if (b >= a) { dias = Math.floor((b - a) / 864e5); meses = Math.max(0, (now[0] - st[0]) * 12 + (now[1] - st[1]) - (now[2] < st[2] ? 1 : 0)); }
        else futura = true; // la fecha de inicio aún no llega: se distingue del caso "sin fecha"
      }
      return {
        y, enero,
        items: [
          [cnt(walks, r => inY(r.day)), 'paseos juntos'],
          [cnt(moments, r => inY(r.date)), 'momentos'],
          [cnt(photos, r => inY(r.taken_on) && r.private !== true), 'fotos'],
          [cnt(letters, r => inY(r.created_at) && r.kind !== 'privada'), 'cartas'],
          [cnt(thanks, r => inY(r.day)), 'gratitudes'],
          [cnt(vouchers, r => r.status === 'cumplido' && inY(r.created_at)), 'vales cumplidos'],
          [cnt(places, r => inY(r.done_on)), 'lugares nuevos'],
          [cnt(cooks, r => inY(r.day)), 'veces cocinando'],
        ],
        meses, dias, racha, futura,
      };
    },
    build(root) {
      root.append(el('p', 'hint', 'Un resumen del año con lo que ya han vivido juntos. Puedes imprimirlo o guardarlo como PDF.'));
      card = el('div', 'anoCard anoPrint');
      btn = el('button', 'primary ghost anoNoPrint', 'Imprimir / guardar PDF'); btn.type = 'button';
      btn.onclick = () => window.print();
      // En enero se ve el año que acaba de terminar; se puede cambiar al nuevo.
      otro = el('button', 'primary ghost anoNoPrint'); otro.type = 'button'; otro.hidden = true;
      otro.onclick = () => C.busy(otro, async () => { verNuevo = !verNuevo; try { this.s = await this.load(); this.render(this.s); } catch { verNuevo = !verNuevo; C.toast('No se pudo cargar. Revisa tu conexión.'); } });
      root.append(card, btn, otro);
    },
    render(s) {
      const tiles = [];
      if (s.dias !== null) tiles.push([s.dias, 'días juntos'], [s.meses, 'meses juntos']);
      for (const [n, label] of s.items) if (n) tiles.push([n, label]);
      if (s.racha) tiles.push([s.racha, 'días de racha']);
      const total = s.items.reduce((a, [n]) => a + (n || 0), 0);
      const frase = total ? FRASES[total % FRASES.length] : 'Este año apenas empieza. Cada paso cuenta.';
      const grid = el('div', 'anoGrid');
      for (const [n, label] of tiles) { const d = el('div', 'anoTile' + (label === 'días juntos' ? ' wide' : '')); d.append(el('strong', 'anoNum', String(n)), el('span', 'anoLabel', label)); grid.append(d); }
      const kick = el('p', 'anoKicker', 'Nuestro ' + s.y);
      otro.hidden = !s.enero; otro.textContent = 'Ver ' + (verNuevo ? s.y - 1 : s.y + 1);
      const pie = el('p', 'anoFrase', frase);
      const aviso = s.dias === null ? el('p', 'hint anoNoPrint', s.futura ? 'Su fecha de inicio aún no llega. Revísala en Ajustes.' : 'Pon su fecha de inicio en Ajustes para ver cuántos días llevan juntos.') : null;
      card.replaceChildren(kick, grid, pie);
      if (aviso) card.append(aviso);
    },
  };
})());

// ---------- Recetas juntos (schema7.sql) ----------
FEATURES.push((() => {
  let list, form, inp, notes, btn;
  return {
    id: 'recetas', title: 'Recetas juntos', icon: 'i-pot', tables: ['recipes', 'recipe_cooks'],
    async load() {
      const [r, c] = await Promise.all([
        sb.from('recipes').select('*').eq('couple_id', S.me.couple_id).order('created_at', { ascending: false }).limit(300),
        sb.from('recipe_cooks').select('*').eq('couple_id', S.me.couple_id).order('day', { ascending: false }).limit(3000),
      ]);
      return r.error || c.error ? bad(r.error || c.error) : { recipes: r.data || [], cooks: c.data || [] };
    },
    build(root) {
      root.append(el('p', 'hint', 'Guarden las recetas que les gustan. Cada vez que cocinen una, márquenla y verán cuántas veces la han hecho.'));
      form = el('form', 'recipeForm');
      inp = el('input'); inp.type = 'text'; inp.maxLength = 80; inp.placeholder = 'Nombre de la receta'; inp.setAttribute('aria-label', 'Nombre de la receta'); inp.required = true;
      notes = el('textarea'); notes.maxLength = 600; notes.rows = 4; notes.placeholder = 'Ingredientes y pasos (opcional)'; notes.setAttribute('aria-label', 'Ingredientes y pasos');
      btn = el('button', 'primary', 'Guardar receta'); btn.type = 'submit';
      form.append(inp, notes, btn);
      form.onsubmit = async e => {
        e.preventDefault(); const title = inp.value.trim(); if (!title) return;
        await C.busy(btn, async () => {
          const row = { title }; const body = notes.value.trim(); if (body) row.notes = body;
          const { error } = await insertRow('recipes', row);
          if (error) { needs(error); return; }
          inp.value = ''; notes.value = ''; C.notify('Agregó una receta nueva 🍲', 'receta'); C.toast('Receta guardada', 'i-pot'); C.refreshSoon();
        });
      };
      list = el('ul', 'list'); root.append(form, sub('Nuestras recetas'), list);
    },
    render({ recipes, cooks }) {
      // Orden: la cocinada más recientemente primero; las que aún no cocinan al final, las nuevas primero.
      const info = recipes.map(r => {
        const mine = cooks.filter(c => c.recipe_id === r.id);
        return { r, n: mine.length, last: mine.reduce((m, c) => (!m || c.day > m ? c.day : m), null) };
      });
      const key = x => x.last || '';
      info.sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0));
      list.replaceChildren(...info.slice(0, 100).map(({ r, n, last }) => {
        const t = el('div', null, r.title);
        t.append(el('small', null, n ? 'Cocinada ' + C.plural(n, 'vez', 'veces') + ' · última vez ' + nice(last) : 'Todavía no la cocinan'));
        if (r.notes) {
          const n2 = el('p', 'recipeNotes', r.notes); n2.tabIndex = 0; n2.setAttribute('role', 'button'); n2.setAttribute('aria-expanded', 'false');
          n2.onclick = () => n2.setAttribute('aria-expanded', String(n2.classList.toggle('open')));
          n2.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); n2.click(); } };
          t.append(n2);
        }
        const l = li(t); l.classList.add('recipeItem');
        const hoy = cooks.filter(c => c.recipe_id === r.id && c.day === today()), mia = hoy.find(c => c.user_id === ME());
        const cook = el('button', 'primary small cookBtn'); label(cook, hoy.length ? 'i-check' : 'i-pot', hoy.length ? 'Cocinada hoy' : 'La cocinamos hoy'); cook.type = 'button'; cook.disabled = !!hoy.length;
        cook.onclick = () => C.busy(cook, async () => {
          const { error } = await insertRow('recipe_cooks', { recipe_id: r.id, day: today() });
          if (error) needs(error); else { C.toast('¡Qué rico!', 'i-pot'); C.refreshSoon(); }
        });
        l.append(cook);
        if (mia) l.append(undoLink(() => borrar('recipe_cooks', d => d.eq('id', mia.id))));
        if (r.user_id === ME()) l.append(xBtn('Borrar receta: ' + r.title, async () => {
          if (!confirm('¿Borrar esta receta? También se borra su historial de cocinadas.')) return;
          const { error } = await sb.from('recipes').delete().eq('id', r.id); if (error) fail(error); else C.refreshSoon();
        }));
        return l;
      }));
      if (!recipes.length) list.append(el('li', 'none', 'Aún no hay recetas. ¡Agreguen la primera!'));
    },
  };
})());

FEATURES.push((() => {
  let dirty = false, form, title, artist, url, note, btn, mineBox, theirBox, histBox;
  const isUrl = v => !v || /^https:\/\/\S+$/.test(v);
  // Tarjeta de una canción: título, artista, nota y enlace (solo https, en pestaña nueva).
  const card = (r, who) => {
    const box = el('div', 'song-card'); box.append(el('small', null, who), el('div', null, r.title + (r.artist ? ' — ' + r.artist : '')));
    if (r.note) box.append(el('small', null, r.note));
    // Defensa extra: solo enlaces https (la base ya lo exige; no se confía solo en eso).
    if (r.url && /^https:\/\//.test(r.url)) { const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Abrir enlace'; a.className = 'primary ghost small songLink'; box.append(a); }
    return box;
  };
  const fill = m => { title.value = m ? m.title : ''; artist.value = (m && m.artist) || ''; url.value = (m && m.url) || ''; note.value = (m && m.note) || ''; };
  return {
    id: 'cancion', title: 'Canción de la semana', icon: 'i-music', tables: ['songs'],
    async load() {
      const r = await sb.from('songs').select('*').eq('couple_id', S.me.couple_id).order('week', { ascending: false }).order('id', { ascending: false }).limit(300);
      return r.error ? bad(r.error) : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Una canción por semana para cada quien. Tu pareja la escucha y así se arma su lista de las dos.'));
      form = el('form', 'song-form');
      title = el('input'); title.type = 'text'; title.maxLength = 80; title.placeholder = 'Canción'; title.setAttribute('aria-label', 'Canción'); title.required = true;
      artist = el('input'); artist.type = 'text'; artist.maxLength = 60; artist.placeholder = 'Artista (opcional)'; artist.setAttribute('aria-label', 'Artista');
      url = el('input'); url.type = 'url'; url.maxLength = 300; url.placeholder = 'Enlace https:// (opcional)'; url.setAttribute('aria-label', 'Enlace de la canción');
      note = el('input'); note.type = 'text'; note.maxLength = 140; note.placeholder = 'Por qué esta semana (opcional)'; note.setAttribute('aria-label', 'Nota');
      btn = el('button', 'primary', 'Guardar mi canción'); btn.type = 'submit';
      form.append(title, artist, url, note, btn);
      form.oninput = () => { dirty = true; };
      form.onsubmit = async e => {
        e.preventDefault(); const t = title.value.trim(); if (!t) return;
        const u = url.value.trim();
        if (!isUrl(u)) { C.toast('El enlace debe empezar con https://'); return; }
        // Upsert por (user_id, week): cada quien tiene una canción por semana y la puede cambiar.
        const row = { couple_id: S.me.couple_id, user_id: ME(), week: weekKey(), title: t, artist: artist.value.trim() || null, url: u || null, note: note.value.trim() || null };
        await C.busy(btn, async () => {
          const { error } = await sb.from('songs').upsert(row, { onConflict: 'user_id,week' });
          if (error) { needs(error); return; }
          dirty = false; form.querySelectorAll('[data-typed]').forEach(i => delete i.dataset.typed); C.toast('Canción guardada', 'i-music'); C.refreshSoon();
        });
      };
      mineBox = el('div'); theirBox = el('div'); histBox = el('div');
      root.append(form, mineBox, theirBox, histBox);
    },
    render(rows) {
      const w = weekKey(), pn = (C.partner() || {}).name || 'Tu pareja';
      const mine = rows.find(r => r.user_id === ME() && r.week === w), theirs = rows.find(r => r.user_id === THEM() && r.week === w);
      if (!dirty && ![title, artist, url, note].includes(document.activeElement)) fill(mine);
      btn.textContent = mine ? 'Cambiar mi canción' : 'Guardar mi canción';
      const quitar = mine ? xBtn('Quitar mi canción de esta semana', async () => { if (!confirm('¿Quitar tu canción de esta semana?')) return; const { error } = await sb.from('songs').delete().eq('id', mine.id); if (error) fail(error); else C.refreshSoon(); }) : null;
      mineBox.replaceChildren(sub('Tu canción de esta semana'));
      if (mine) { const l = li(card(mine, 'Tú')); l.append(quitar); mineBox.append(ul(l)); }
      else mineBox.append(el('p', 'hint', 'Aún no eliges tu canción esta semana.'));
      theirBox.replaceChildren(sub('La de ' + pn + ' esta semana'));
      theirBox.append(theirs ? ul(li(card(theirs, pn))) : el('p', 'hint', pn + ' aún no ha elegido su canción esta semana.'));
      const weeks = [...new Set(rows.filter(r => r.week !== w).map(r => r.week))].slice(0, 60);
      histBox.replaceChildren(sub('Semanas anteriores'));
      if (!weeks.length) histBox.append(el('p', 'hint', 'Aquí va a quedar la historia de sus canciones, semana a semana.'));
      for (const wk of weeks) {
        const box = el('div', 'song-week'); box.append(el('small', 'song-day', 'Semana del ' + nice(wk)));
        box.append(ul(...rows.filter(r => r.week === wk).map(r => li(card(r, r.user_id === ME() ? 'Tú' : pn)))));
        histBox.append(box);
      }
    },
  };
})());

// ---------- Lugares por probar (schema7.sql) ----------
FEATURES.push((() => {
  const KINDS = [['comer', 'Comer'], ['cafe', 'Café'], ['paseo', 'Paseo'], ['otro', 'Otro']];
  const LBL = Object.fromEntries(KINDS);
  const paintSeg = (box, val) => [...box.children].forEach(b => { const on = b.dataset.v === val; b.setAttribute('aria-pressed', on); b.setAttribute('aria-selected', on); });
  let last = [], filt = 'todos', kindSel = 'comer', form, nameIn, noteIn, kseg, filterBox, count, surprise, pick, pendBox, visBox;
  const filtered = () => last.filter(p => filt === 'todos' || p.kind === filt);
  const mark = async (p, on) => { const { error } = await sb.from('todo_places').update({ done_on: on ? today() : null }).eq('id', p.id); if (error) fail(error); else C.refreshSoon(); };
  const card = (p) => {
    const t = el('div', null, p.name), meta = [LBL[p.kind] || LBL.otro, p.user_id === ME() ? 'lo agregaste tú' : 'lo agregó ' + C.nameOf(p.user_id)];
    if (p.note) meta.push(p.note);
    t.append(el('small', null, meta.join(' · ')));
    return t;
  };
  const draw = () => {
    const all = filtered(), pend = all.filter(p => !p.done_on), vis = all.filter(p => p.done_on).sort((a, b) => b.done_on.localeCompare(a.done_on));
    const totalPend = last.filter(p => !p.done_on).length, totalVis = last.length - totalPend;
    count.textContent = C.plural(totalPend, 'lugar por probar', 'lugares por probar') + ' · ' + C.plural(totalVis, 'visitado', 'visitados');
    surprise.disabled = !pend.length;
    if (!pend.some(p => pick.textContent.startsWith(p.name + ' · '))) pick.textContent = ''; // el elegido ya se visitó o se quitó
    pendBox.replaceChildren(...pend.map(p => {
      const b = el('button', 'primary small lugaresAct', 'Ya fuimos'); b.type = 'button'; b.onclick = () => C.busy(b, () => mark(p, true));
      const c = card(p), cb = el('button', 'primary ghost small lugaresCita'); cb.type = 'button';
      const yaCita = S.plans.some(x => x.kind === 'cita' && x.title === 'Ir a ' + p.name);
      cb.textContent = yaCita ? 'Ya en la ruleta' : 'Para cita';
      cb.setAttribute('aria-label', yaCita ? p.name + ' ya está en la ruleta de citas' : 'Usar ' + p.name + ' para nuestra próxima cita');
      cb.disabled = yaCita;
      cb.onclick = () => C.busy(cb, async () => {
        if (S.plans.some(x => x.kind === 'cita' && x.title === 'Ir a ' + p.name)) return;
        const { error } = await sb.from('plans').insert({ couple_id: S.me.couple_id, user_id: ME(), title: 'Ir a ' + p.name, kind: 'cita' });
        if (error) fail(error); else { C.toast('Listo, ya está en la ruleta', 'i-sparkle'); C.refreshSoon(); }
      });
      const l = li(c, cb, b); l.className = 'lugaresCard lugaresPend';
      if (p.user_id === ME()) l.append(xBtn('Quitar ' + p.name, async () => { if (!confirm('¿Quitar este lugar?')) return; const { error } = await sb.from('todo_places').delete().eq('id', p.id); if (error) fail(error); else C.refreshSoon(); }));
      return l;
    }));
    if (!pend.length) pendBox.append(el('li', 'none', filt === 'todos' && !totalPend ? 'Aún no hay lugares. ¡Agreguen el primero!' : 'No hay lugares pendientes de este tipo.'));
    visBox.replaceChildren(...vis.map(p => {
      const b = el('button', 'primary ghost small lugaresAct', 'Volver a pendiente'); b.type = 'button'; b.onclick = () => C.busy(b, () => mark(p, false));
      const c = card(p); c.append(el('small', null, 'Fuimos el ' + nice(p.done_on)));
      const l = li(c, b); l.className = 'lugaresCard'; return l;
    }));
    if (!vis.length) visBox.append(el('li', 'none', 'Todavía no marcan ninguno como visitado.'));
  };
  return {
    id: 'lugares', title: 'Lugares por probar', icon: 'i-pin', tables: ['todo_places'],
    async load() {
      const r = await sb.from('todo_places').select('*').eq('couple_id', S.me.couple_id).order('created_at', { ascending: false }).limit(500);
      return r.error ? bad(r.error) : r.data || [];
    },
    build(root) {
      root.append(el('p', 'hint', 'Restaurantes, cafés y paseos de su ciudad que todavía no visitan. Cuando vayan, márquenlo y pasa a Visitados.'));
      count = el('p', 'hint');
      form = el('form'); nameIn = el('input'); nameIn.type = 'text'; nameIn.maxLength = 80; nameIn.required = true; nameIn.placeholder = 'Tacos al pastor, café con terraza…'; nameIn.setAttribute('aria-label', 'Nombre del lugar');
      noteIn = el('input'); noteIn.type = 'text'; noteIn.maxLength = 200; noteIn.placeholder = 'Nota (opcional)'; noteIn.setAttribute('aria-label', 'Nota del lugar');
      kseg = el('div', 'seg lugaresKind'); kseg.setAttribute('role', 'group'); kseg.setAttribute('aria-label', 'Tipo de lugar');
      for (const [k, t] of KINDS) { const b = el('button', null, t); b.type = 'button'; b.dataset.v = k; b.onclick = () => { kindSel = k; paintSeg(kseg, k); }; kseg.append(b); }
      paintSeg(kseg, kindSel);
      const addBtn = el('button', 'primary', 'Agregar lugar'); addBtn.type = 'submit';
      form.append(nameIn, kseg, noteIn, addBtn);
      form.onsubmit = async e => {
        e.preventDefault(); const name = nameIn.value.trim(); if (!name) { C.toast('Escribe el nombre del lugar'); return; }
        if (last.some(p => !p.done_on && p.name.trim().toLowerCase() === name.toLowerCase())) { C.toast('Ese lugar ya está en la lista'); return; }
        await C.busy(addBtn, async () => {
          const row = { name, kind: kindSel }; if (noteIn.value.trim()) row.note = noteIn.value.trim();
          const { error } = await insertRow('todo_places', row);
          if (error) { needs(error); return; }
          nameIn.value = noteIn.value = ''; C.toast('Lugar agregado', 'i-pin'); C.refreshSoon();
        });
      };
      filterBox = el('div', 'seg lugaresFiltro'); filterBox.setAttribute('role', 'group'); filterBox.setAttribute('aria-label', 'Filtrar por tipo');
      for (const [v, t] of [['todos', 'Todos'], ...KINDS]) { const b = el('button', null, t); b.type = 'button'; b.dataset.v = v; b.onclick = () => { filt = v; paintSeg(filterBox, v); pick.textContent = ''; draw(); }; filterBox.append(b); }
      paintSeg(filterBox, filt);
      surprise = el('button', 'primary ghost', 'Sorpréndenos'); surprise.type = 'button'; pick = el('p', 'q center');
      surprise.onclick = () => { const pend = filtered().filter(p => !p.done_on); if (!pend.length) { C.toast('No hay lugares pendientes con ese filtro'); return; } const p = pend[Math.floor(Math.random() * pend.length)]; pick.textContent = p.name + ' · ' + (LBL[p.kind] || LBL.otro); };
      pendBox = el('ul', 'list'); visBox = el('ul', 'list');
      root.append(count, form, filterBox, surprise, pick, sub('Por probar'), pendBox, sub('Visitados'), visBox);
    },
    render(rows) { last = rows; draw(); },
  };
})());

// ---------- Rutina compartida (schema7.sql) ----------
FEATURES.push((() => {
  const SLOTS = { manana: 'Mañana', noche: 'Noche' }, MAX_SLOT = 5, MAX_DAYS = 400;
  const miss = isMissing;
  const dayOf = iso => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date(iso));
  const addDays = (s, n) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) + n * 864e5).toISOString().slice(0, 10);
  const key = (u, id, day) => u + '|' + id + '|' + day;
  // Pasos que aplican a un día: los creados ese día o antes.
  const aplica = (items, day) => items.filter(it => dayOf(it.created_at) <= day);
  // true si los dos completaron todos los pasos que aplicaban ese día; null si no había pasos.
  function completo(s, day) {
    const act = aplica(s.items, day);
    if (!act.length) return null;
    return [ME(), THEM()].every(u => u && cuenta(s, u, act, day) >= act.length);
  }
  // Cuántos pasos marcó alguien ese día. De la pareja solo llega el número (schema13); sin schema13 se cuentan las marcas.
  const cuenta = (s, u, act, day) => u === THEM() && s.pc ? (s.pc.get(day) || 0) : act.filter(it => s.set.has(key(u, it.id, day))).length;
  // Días completos seguidos hacia atrás. Si hoy aún no está completo, la racha no se rompe: cuenta desde ayer.
  function racha(s) {
    const t = today(), limite = addDays(t, -MAX_DAYS);
    let day = completo(s, t) ? t : addDays(t, -1), n = 0;
    while (day >= limite && completo(s, day)) { n++; day = addDays(day, -1); }
    return n;
  }
  let cur = null, bars, box, prog, done, streakLine, form, label, slotIn, addBtn;
  const lists = {};

  async function toggle(it, on) {
    const t = today();
    const { error } = on
      ? await insertRow('routine_checks', { item_id: it.id })
      : await sb.from('routine_checks').delete().eq('user_id', ME()).eq('item_id', it.id).eq('day', t);
    // 23505: ya estaba marcado (doble toque); no es un error para la persona.
    if (error && error.code !== '23505') { miss(error) ? C.toast(MISSING) : fail(error); return; }
    C.refreshSoon();
  }
  const itemRow = (it, t) => {
    const hecho = cur.set.has(key(ME(), it.id, t));
    const b = el('button'); b.type = 'button'; b.className = 'routineChk'; b.textContent = hecho ? '✓' : '○';
    b.setAttribute('aria-pressed', String(hecho)); b.setAttribute('aria-label', (hecho ? 'Desmarcar: ' : 'Marcar: ') + it.label);
    b.onclick = () => C.busy(b, () => toggle(it, !hecho));
    const l = li(b, el('div', 'routineTxt', it.label));
    if (it.user_id === ME()) l.append(xBtn('Quitar paso', async () => {
      if (!confirm('¿Quitar este paso? Se borran sus marcas.')) return;
      const { error } = await sb.from('routine_items').delete().eq('id', it.id); if (error) fail(error); else C.refreshSoon();
    }));
    return l;
  };

  return {
    id: 'rutina', title: 'Rutina compartida', icon: 'i-list', tables: ['routine_items', 'routine_checks'],
    async load() {
      const [a, b, p] = await Promise.all([
        sb.from('routine_items').select('*').eq('couple_id', S.me.couple_id).order('id', { ascending: true }).limit(20),
        // Sin paginar, el límite de 1000 filas cortaba la racha en unos 25 días (2 personas × 20 pasos).
        todas(() => sb.from('routine_checks').select('user_id,item_id,day').eq('couple_id', S.me.couple_id).gte('day', addDays(today(), -MAX_DAYS)).order('day', { ascending: false }).order('item_id').order('user_id'), MAX_DAYS * MAX_SLOT * 4),
        sb.rpc('routine_partner', { p_from: addDays(today(), -MAX_DAYS) }),
      ]);
      if (a.error || b.error) return bad(a.error || b.error);
      const checks = b.data || [];
      const pc = p && !p.error && Array.isArray(p.data) ? new Map(p.data.map(r => [r.day, r.n])) : null;
      return { items: a.data || [], checks, pc, set: new Set(checks.map(c => key(c.user_id, c.item_id, c.day))) };
    },
    build(root) {
      root.append(el('p', 'hint', 'Pasos pequeños que cada quien hace cada día. Tu pareja ve cuántos llevas, no cuáles.'));
      box = el('div', 'box routineBox'); prog = el('p', 'q center'); done = el('p', 'q center routineDone'); done.hidden = true; streakLine = el('p', 'hint cdoLine');
      bars = el('div', 'rutBars'); bars.setAttribute('aria-hidden', 'true'); for (let i = 0; i < 2; i++) { const b = el('div', 'bar'); b.append(el('i')); bars.append(b); }
      box.append(prog, bars, done, streakLine);
      form = el('form', 'row routineAdd');
      label = el('input'); label.type = 'text'; label.maxLength = 60; label.placeholder = 'Nuevo paso, ej. tomar agua'; label.setAttribute('aria-label', 'Nuevo paso'); label.required = true;
      slotIn = el('select'); slotIn.setAttribute('aria-label', 'Parte del día');
      for (const [v, t] of Object.entries(SLOTS)) { const o = el('option', null, t); o.value = v; slotIn.append(o); }
      addBtn = el('button', 'primary small', 'Agregar'); addBtn.type = 'submit';
      form.append(label, slotIn, addBtn);
      form.onsubmit = async e => {
        e.preventDefault(); const text = label.value.trim(); if (!text) return;
        await C.busy(addBtn, async () => {
          const slot = slotIn.value;
          if (cur && cur.items.filter(it => it.slot === slot).length >= MAX_SLOT) { C.toast('Ya hay ' + MAX_SLOT + ' pasos en la ' + SLOTS[slot].toLowerCase()); return; }
          const { error } = await insertRow('routine_items', { label: text, slot });
          if (error) { miss(error) ? C.toast(MISSING) : fail(error); return; }
          label.value = ''; C.toast('Paso agregado', 'i-check'); C.refreshSoon();
        });
      };
      for (const s of Object.keys(SLOTS)) lists[s] = el('ul', 'list');
      root.append(box, form, sub('Mañana'), lists.manana, sub('Noche'), lists.noche);
    },
    render(s) {
      cur = s;
      const t = today(), act = aplica(s.items, t), pn = (C.partner() || {}).name || 'Tu pareja';
      const mine = act.filter(it => s.set.has(key(ME(), it.id, t))).length;
      const theirs = THEM() ? Math.min(act.length, cuenta(s, THEM(), act, t)) : 0;
      prog.textContent = s.items.length ? 'Tú: ' + mine + ' de ' + act.length + ' · ' + pn + ': ' + theirs + ' de ' + act.length : 'Agreguen sus primeros pasos abajo.';
      bars.hidden = !act.length;
      [mine, theirs].forEach((v, i) => { bars.children[i].firstChild.style.transform = 'scaleX(' + (act.length ? v / act.length : 0) + ')'; });
      const hoy = completo(s, t);
      done.textContent = 'Día completo'; done.hidden = !hoy;
      const r = racha(s);
      streakLine.textContent = r ? 'Racha: ' + C.plural(r, 'día completo', 'días completos') + (r >= 7 && r % 7 === 0 ? ' · ¡' + (r / 7 === 1 ? 'Una semana completa' : r / 7 + ' semanas completas') + '!' : '') : 'Cuando los dos completen todo, empieza la racha.';
      for (const slot of Object.keys(SLOTS)) {
        const its = s.items.filter(it => it.slot === slot);
        lists[slot].replaceChildren(...its.map(it => itemRow(it, t)));
        if (!its.length) lists[slot].append(el('li', 'none', 'Sin pasos en esta parte del día.'));
      }
    },
  };
})());

// ---------- Tradiciones anuales (schema7.sql: traditions y tradition_done) ----------
FEATURES.push((() => {
  let form, tit, mes, dia, nota, btn, list;
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // febrero admite 29 (se valida el año en la base y aquí solo el máximo)
  const bisiesto = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  // Fecha de una tradición en un año. El 29 de febrero cae el 28 en los años que no son bisiestos.
  const fechaEn = (y, m, d) => new Date(y, m - 1, m === 2 && d === 29 && !bisiesto(y) ? 28 : d);
  // Hoy según Monterrey, a medianoche local (solo se usan año, mes y día).
  const hoyDate = () => { const t = today(); return new Date(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10)); };
  // Próxima vez a partir de hoy (si ya pasó este año, el siguiente).
  // Año al que corresponde marcarla: si acaba de pasar la del año anterior (p. ej. 31 dic marcada en enero), ese.
  const anioDe = (t, hoy) => { const y = hoy.getFullYear(), ant = fechaEn(y - 1, t.month, t.day), gap = (hoy - ant) / 864e5; return gap >= 0 && gap <= 30 ? y - 1 : y; };
  const proxima = (t, hoy) => { const f = fechaEn(hoy.getFullYear(), t.month, t.day); return f < hoy ? fechaEn(hoy.getFullYear() + 1, t.month, t.day) : f; };
  return {
    id: 'tradiciones', title: 'Tradiciones anuales', icon: 'i-repeat', tables: ['traditions', 'tradition_done'],
    async load() {
      const [t, d] = await Promise.all([
        sb.from('traditions').select('*').eq('couple_id', S.me.couple_id).order('created_at', { ascending: true }).limit(100),
        sb.from('tradition_done').select('tradition_id,year,user_id').eq('couple_id', S.me.couple_id).limit(2000),
      ]);
      return t.error || d.error ? bad(t.error || d.error) : { t: t.data || [], d: d.data || [] };
    },
    build(root) {
      root.append(el('p', 'hint', 'Los rituales que repiten cada año: el primer café, ir a la playa, su aniversario. Les decimos cuánto falta y cuántas veces lo han hecho.'));
      form = el('form'); tit = el('input'); tit.type = 'text'; tit.maxLength = 80; tit.placeholder = 'Ej. Primer café del año'; tit.setAttribute('aria-label', 'Nombre de la tradición'); tit.required = true;
      const fecha = el('div', 'row');
      mes = el('select'); mes.setAttribute('aria-label', 'Mes');
      MESES.forEach((m, i) => { const o = el('option', null, m); o.value = String(i + 1); mes.append(o); });
      mes.value = String(+today().slice(5, 7));
      dia = el('input'); dia.type = 'number'; dia.min = '1'; dia.max = '31'; dia.inputMode = 'numeric'; dia.placeholder = 'Día'; dia.setAttribute('aria-label', 'Día'); dia.required = true;
      fecha.append(mes, dia);
      nota = el('input'); nota.type = 'text'; nota.maxLength = 200; nota.placeholder = 'Nota (opcional)'; nota.setAttribute('aria-label', 'Nota');
      btn = el('button', 'primary', 'Agregar tradición'); btn.type = 'submit';
      form.append(tit, fecha, nota, btn);
      form.onsubmit = async e => {
        e.preventDefault();
        const title = tit.value.trim(), m = +mes.value, d = Math.floor(+dia.value);
        if (!title) { C.toast('Ponle nombre a la tradición'); return; }
        if (!(d >= 1 && d <= DIAS[m - 1])) { C.toast('Ese día no existe en ' + MESES[m - 1] + '. Revisa el día.'); return; }
        await C.busy(btn, async () => {
          const row = { title, month: m, day: d }; if (nota.value.trim()) row.note = nota.value.trim();
          const { error } = await insertRow('traditions', row);
          if (error) { needs(error); return; }
          tit.value = ''; nota.value = ''; dia.value = ''; C.toast('Tradición agregada', 'i-cal'); C.refreshSoon();
        });
      };
      list = el('ul', 'list');
      root.append(form, sub('Nuestras tradiciones'), list);
    },
    render(s) {
      const hoy = hoyDate(), anio = +today().slice(0, 4);
      const items = s.t.map(t => { const f = proxima(t, hoy); return { t, f, dias: Math.round((f - hoy) / 864e5) }; })
        .sort((a, b) => a.f - b.f || a.t.id - b.t.id);
      const filas = items.map(({ t, f, dias }) => {
        const hechas = s.d.filter(x => x.tradition_id === t.id), an = anioDe(t, hoy), marca = hechas.find(x => x.year === an), ya = !!marca;
        const cuando = dias === 0 ? '¡Hoy!' : dias === 1 ? 'Mañana' : 'Faltan ' + C.plural(dias, 'día', 'días');
        const cuerpo = el('div', null, t.title);
        cuerpo.append(el('small', null, f.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' }) + ' · ' + cuando));
        if (t.note) cuerpo.append(el('small', null, t.note));
        cuerpo.append(el('small', null, hechas.length ? 'La hicimos ' + C.plural(hechas.length, 'vez', 'veces') : 'Todavía no la hemos hecho'));
        const num = el('span', 'tradNum'); num.setAttribute('aria-hidden', 'true'); num.append((() => { const bb = el('b'); if (dias) bb.textContent = String(dias); else bb.innerHTML = '<svg aria-hidden="true"><use href="#i-sparkle"/></svg>'; return bb; })(), el('small', null, !dias ? 'hoy' : dias === 1 ? 'día' : 'días'));
        const l = li(num, cuerpo), acc = el('div', 'row tradAcc');
        l.classList.add('tradLi');
        const b = el('button', 'primary small', ya ? (an === anio ? 'Hecha este año' : 'Hecha en ' + an) : (an === anio ? 'La hicimos este año' : 'La hicimos (' + an + ')')); b.type = 'button'; b.disabled = ya; if (ya) b.classList.add('hecha');
        if (!ya) b.onclick = () => C.busy(b, async () => {
          const { error } = await insertRow('tradition_done', { tradition_id: t.id, year: an });
          if (error) {
            if (error.code === '23505' || /duplicate key/i.test(error.message || '')) C.refreshSoon(); // ya la marcó tu pareja
            else needs(error);
            return;
          }
          C.toast('¡Qué bonito!', 'i-heart'); C.refreshSoon();
        });
        acc.append(b);
        if (marca && marca.user_id === ME()) acc.append(undoLink(() => borrar('tradition_done', d => d.eq('tradition_id', t.id).eq('year', an).eq('user_id', ME()))));
        if (t.user_id === ME()) acc.append(xBtn('Borrar tradición: ' + t.title, async () => { if (!confirm('¿Borrar esta tradición? También se borran sus marcas.')) return; const { error } = await sb.from('traditions').delete().eq('id', t.id); if (error) fail(error); else C.refreshSoon(); }));
        l.append(acc);
        return l;
      });
      list.replaceChildren(...filas);
      if (!items.length) list.append(el('li', 'none', 'Aún no hay tradiciones. Agrega la primera, como el primer café del año.'));
    },
  };
})());

export const TABLES = FEATURES.flatMap(f => f.tables || []);
