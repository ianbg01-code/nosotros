// Intimidad: relaciones y pastilla del día siguiente (AE). Es dato de salud íntimo: nada de notificaciones,
// respaldo, "Hoy" ni "Nuestro año". Textos y reglas médicas viven en intimidad-content.js (sin DOM).
import { TIME_ZONE } from './config.js';
import { isMissing } from './cuidado2.js';
import { fertileOn, startDays, holder } from './cycle.js';
import { proteccionPorDefecto } from './metodo.js';
import { SIN_PROTECCION, PROTECCION, AE, ventanas, notasVentana, despuesAEPorDia, pruebaSugerida, resumen, riesgo, FUENTES, AVISO } from './intimidad-content.js';

// ec_doses no va en realtime (al borrar revelaría la llave): sus cambios llegan por cycle_settings, que el trigger actualiza.
export const TABLES = ['intimacy'];
let C, sb, S, $, el;
const MISSING = 'Esta parte aún se está preparando. Vuelve en un ratito.';
const PROT_KEYS = ['condon', 'hormonal', 'diu', 'interrumpido', 'ninguna', 'otro', 'nose'];
const AE_KEYS = ['levonorgestrel', 'ulipristal', 'otra', 'nose'];
const pad = n => String(n).padStart(2, '0');
// "Hoy" en la zona de la app (igual que el resto).
const DAYF = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });
const hoy = () => DAYF.format(new Date());
const diaDe = iso => DAYF.format(new Date(iso));
const diasEntre = iso => Math.round((Date.parse(hoy() + 'T00:00:00Z') - Date.parse(diaDe(iso) + 'T00:00:00Z')) / 864e5); // días calendario en la zona de la app
const shift = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const niceD = s => new Date(s + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
const niceHora = iso => new Date(iso).toLocaleString('es-MX', { timeZone: TIME_ZONE, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const localInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const horas = n => n < 1 ? 'menos de 1 h' : Math.round(n) + ' h';
// prot null = todavía no ha elegido: se preselecciona según el método activo (metodo.js) o 'No sé'.
const blankDraft = () => ({ day: '', prot: null, falla: false, note: '', at: '', kind: 'levonorgestrel', link: '', vomit: false, by: '' });
// Protección sugerida por el método activo, o 'nose'. Si metodo.js aún no carga, no pasa nada.
const protDefecto = dia => { try { return proteccionPorDefecto(dia) || 'nose'; } catch { return 'nose'; } };
const AVISO_BORRAR = 'Se borran las relaciones que anotaron los dos y las pastillas que tú anotaste o tomaste.';

// Estado de la sección. El borrador de los formularios sobrevive a cada redibujo (cambios en vivo).
const st = { rels: [], ecs: [], miss: { rels: false, ecs: false }, form: null, draft: blankDraft(), focus: null, fuOpen: false, histOpen: false, masWin: new Set() };
const ME = () => S.user.id;
const needs = e => isMissing(e) ? C.toast(MISSING) : C.toast(C.errText(e));
const who = id => (S.members.find(m => m.user_id === id)?.name || 'Tu pareja');
// Relaciones sin protección de los últimos 5 días que aún no tienen pastilla ligada (la más reciente primero).
const porCubrir = () => st.rels.filter(r => r.day >= shift(hoy(), -5) && SIN_PROTECCION.has(r.protection) && !st.ecs.some(e => e.intimacy_id === r.id));

// Guardados compartidos: el formulario de esta sección y la tarjeta del día en el calendario del ciclo (cycle.js) usan estos dos.
export async function addRel(day, protection, note) {
  const { error } = await sb.from('intimacy').insert({ couple_id: S.me.couple_id, user_id: ME(), day, protection, note: note || null });
  if (error) { needs(error); return false; }
  C.toast('Anotado', 'i-heart-o'); C.refreshSoon(); return true;
}
// Pastilla: `at` (ISO) o `day` (fecha; si no es hoy, se anota al mediodía de ese día).
export async function addEc({ day, at, kind, takenBy, intimacyId = null, vomited = false }) {
  const when = at ? new Date(at) : ((!day || day === hoy()) ? new Date() : new Date(day + 'T12:00:00'));
  const { error } = await sb.from('ec_doses').insert({ couple_id: S.me.couple_id, user_id: ME(), taken_by: takenBy || holder(), taken_at: when.toISOString(), kind: kind || 'nose', intimacy_id: intimacyId ? Number(intimacyId) : null, vomited: !!vomited });
  if (error) { needs(error); return false; }
  C.toast('Anotado', 'i-heart-o'); C.refreshSoon(); return true;
}

export function setup(ctx) { C = ctx; ({ sb, S, $, el } = ctx); }

export async function load() {
  const cid = S.me.couple_id;
  const [r, e] = await Promise.all([
    sb.from('intimacy').select('*').eq('couple_id', cid).order('day', { ascending: false }).limit(300),
    sb.from('ec_doses').select('*').eq('couple_id', cid).order('taken_at', { ascending: false }).limit(100)
  ]);
  for (const [k, res] of [['rels', r], ['ecs', e]]) {
    if (!res.error) { st[k] = res.data || []; st.miss[k] = false; }
    else if (isMissing(res.error)) { st[k] = []; st.miss[k] = true; }
    else console.warn('[intimidad]', k, res.error); // otro error: se conserva lo que ya había
  }
}

// Días con marca para el calendario del ciclo (cycle.js los pinta con ♥ y pastilla).
// Días en que esa persona tomó la pastilla (solo los que quien mira puede ver): el ciclo así no entra al cálculo.
export function ecDays(uid) { return st.ecs.filter(x => x.taken_by === uid).map(x => diaDe(x.taken_at)); }
export function marks() {
  return { rel: new Set(st.rels.map(x => x.day)), ec: new Set(st.ecs.map(x => diaDe(x.taken_at))) };
}

export function render() {
  const box = $('intimBody');
  if (!box || !S.me) return;
  const a = document.activeElement;
  if (a && box.contains(a) && a.matches('input:not([type=checkbox]),select,textarea')) return; // no interrumpir mientras escribe
  paint();
}

// Redibuja y devuelve el foco al control que lo tenía (por data-fk), para teclado y lector de pantalla.
function paint() {
  const box = $('intimBody'), a = document.activeElement;
  const fk = a && box.contains(a) && a.dataset.fk ? a.dataset.fk : null;
  box.replaceChildren();
  build(box);
  const sel = st.focus || (fk ? `[data-fk="${fk}"]` : null);
  st.focus = null;
  if (sel) box.querySelector(sel)?.focus({ preventScroll: true });
}

// Para los botones rápidos del ciclo: qué tablas faltan (no mostrar lo que no existe).
export const faltan = () => ({ rels: st.miss.rels, ecs: st.miss.ecs });
// Abre el formulario de relación (fecha de hoy) o de pastilla, con el foco en el primer campo. La sección debe estar visible.
export const abrirRelacion = () => openForm('rel');
export const abrirPastilla = () => openForm('ec');

function openForm(k) {
  st.form = k;
  if (k === 'rel') { st.draft.day = hoy(); st.focus = '[data-fk="rel-day"]'; }
  if (k === 'ec') { st.draft.at = localInput(new Date()); st.draft.link = String(porCubrir()[0]?.id || ''); st.draft.by = holder(); st.focus = '[data-fk="ec-at"]'; }
  paint();
}
const resetDraft = () => { st.draft = blankDraft(); st.form = null; };

// ---------- vista ----------
function build(box) {
  const now = new Date(), card = el('section', 'glass im-sec');
  card.setAttribute('aria-labelledby', 'imTitle');
  const h = el('h2', 'im-title', 'Intimidad'); h.id = 'imTitle';
  card.append(h);
  const sinTablas = st.miss.rels && st.miss.ecs;
  if (st.miss.rels || st.miss.ecs) card.append(el('p', 'hint notice', MISSING));

  if (!sinTablas) {
    const acts = el('div', 'im-acts');
    acts.append(toggle('rel', 'Anotar relación'), toggle('ec', 'Anoté una pastilla'));
    card.append(acts);
    if (st.form === 'rel') card.append(relForm());
    if (st.form === 'ec') card.append(ecForm());
  }

  // Tarjetas derivadas: ventana abierta, qué esperar, prueba sugerida.
  for (const v of ventanas(st.rels, st.ecs, now)) { const c = winCard(v); if (c) card.append(c); }
  const pr = pruebaSugerida(st.rels, st.ecs, startDays(), now, null, holder() === ME());
  // "Después de la pastilla": completa hasta el día 10, corta del 11 al 35 (intimidad-content.js).
  const ultima = st.ecs[0];
  const despues = ultima && despuesAEPorDia(ultima, now, ultima.taken_by === ME(), diasEntre(ultima.taken_at), false); // la prueba ya tiene su propia tarjeta (pruebaSugerida): no repetirla
  if (despues) card.append(afterCard(despues));
  if (pr) { const c = el('section', 'im-card'); c.append(el('p', 'im-lead', pr.texto), el('p', 'im-meta', 'Desde el ' + niceD(pr.desde))); card.append(c); }

  if (st.rels.length || st.ecs.length) card.append(history(now));
  else if (!sinTablas) card.append(el('p', 'im-meta', 'Aún no hay nada anotado.'));

  const fu = el('details', 'im-fold'); fu.open = st.fuOpen; fu.ontoggle = () => { st.fuOpen = fu.open; };
  const sm = el('summary', null, 'Fuentes'); sm.dataset.fk = 'fuentes';
  fu.append(sm);
  const ul = el('ul', 'im-src');
  for (const f of FUENTES) ul.append(el('li', null, f.nombre));
  fu.append(ul);
  card.append(el('p', 'hint', AVISO), fu);
  box.append(card);
}

// Resumen, listas y borrado, plegados para que la sección no alargue la pestaña.
function history(now) {
  const d = el('details', 'im-fold'); d.open = st.histOpen; d.ontoggle = () => { st.histOpen = d.open; };
  const sm = el('summary', null, 'Resumen y registros'); sm.dataset.fk = 'hist';
  const inner = el('div', 'im-hist');
  inner.append(summary(now));
  if (st.rels.length) inner.append(relList());
  if (st.ecs.length) inner.append(ecList());
  const b = el('button', 'link im-danger', 'Borrar todo lo de Intimidad'); b.type = 'button'; b.dataset.fk = 'delall';
  b.onclick = () => delAll(b); inner.append(b);
  d.append(sm, inner);
  return d;
}

function toggle(k, text) {
  const b = el('button', 'primary ghost im-btn', text); b.type = 'button'; b.dataset.fk = 'tg-' + k;
  b.setAttribute('aria-expanded', String(st.form === k));
  b.onclick = () => openForm(st.form === k ? null : k);
  return b;
}

function winCard(v) {
  const d = v.rel, levo = v.levo && v.levo.restan > 0, uli = v.uli && v.uli.restan > 0;
  if (!levo && !uli) return null;
  const c = el('section', 'im-card im-win');
  c.append(el('p', 'im-k', 'Ventana abierta · ' + niceD(d.day)));
  const ul = el('ul', 'im-list');
  if (levo) ul.append(el('li', null, 'Levonorgestrel: quedan ' + horas(v.levo.restan) + ' (hasta ' + AE.levonorgestrel.horas + ' h)'));
  if (uli) ul.append(el('li', null, 'Ulipristal: quedan ' + horas(v.uli.restan) + ' (hasta ' + AE.ulipristal.horas + ' h)'));
  c.append(ul);
  // Lo urgente a la vista; el resto, plegado.
  const [primera, ...resto] = notasVentana(!levo);
  c.append(el('p', 'im-meta', primera));
  if (!levo) c.append(el('p', 'im-meta', resto.splice(1, 1)[0])); // nota de "pasadas las 72 h"
  // La pastilla que anota ella solo se ve aquí si comparte su ciclo: que él no lo lea como "no la tomó".
  if (holder() !== ME()) c.append(el('p', 'im-meta', 'Si ya se tomó una y no la anotaste tú, puede que no aparezca aquí.'));
  const d2 = el('details', 'im-fold'), sm = el('summary', null, 'Antes de ir a la farmacia');
  sm.dataset.fk = 'win-' + d.id; d2.open = st.masWin.has(d.id);
  d2.ontoggle = () => { d2.open ? st.masWin.add(d.id) : st.masWin.delete(d.id); };
  d2.append(sm, ...resto.map(t => el('p', 'im-meta', t)));
  c.append(d2);
  return c;
}

function afterCard(q) {
  const c = el('section', 'im-card' + (q.urgente ? ' im-urgente' : ''));
  c.append(el('p', 'im-k', q.titulo));
  const ul = el('ul', 'im-list');
  q.puntos.forEach(t => ul.append(el('li', null, t)));
  c.append(ul);
  return c;
}

function summary(now) {
  const r = resumen(st.rels, st.ecs, now), c = el('section', 'im-card');
  c.append(el('p', 'im-k', 'Resumen'));
  const ul = el('ul', 'im-list');
  if (Number.isFinite(r.mes)) ul.append(el('li', null, 'Relaciones este mes: ' + r.mes));
  if (Number.isFinite(r.anio)) ul.append(el('li', null, 'Relaciones en los últimos 12 meses: ' + r.anio));
  for (const k of Object.keys(r.porProteccion || {})) if (r.porProteccion[k] > 0) ul.append(el('li', null, (PROTECCION[k] || k) + ': ' + r.porProteccion[k]));
  if (Number.isFinite(r.aeAnio)) ul.append(el('li', null, 'Pastillas en los últimos 12 meses: ' + r.aeAnio));
  c.append(ul);
  if (r.notaAE) c.append(el('p', 'im-meta', r.notaAE));
  return c;
}

function relList() {
  const box = el('section', 'im-card'), ul = el('ul', 'im-list im-rows');
  box.append(el('p', 'im-k', 'Relaciones recientes'));
  for (const r of st.rels.slice(0, 8)) {
    const li = el('li', 'im-row'), info = el('div', 'im-info');
    info.append(el('b', null, niceD(r.day)), el('span', 'im-meta', PROTECCION[r.protection] || r.protection));
    if (r.note) info.append(el('span', 'im-meta', r.note));
    const rk = riesgo(r, fertileOn); if (rk) info.append(el('span', 'im-meta', rk));
    if (st.ecs.some(e => e.intimacy_id === r.id)) info.append(el('span', 'im-meta', 'Con pastilla anotada'));
    li.append(info, delBtn('Borrar la relación del ' + niceD(r.day), 'del-rel-' + r.id, () => delRel(r)));
    ul.append(li);
  }
  box.append(ul);
  return box;
}

function ecList() {
  const box = el('section', 'im-card'), ul = el('ul', 'im-list im-rows');
  box.append(el('p', 'im-k', 'Pastillas anotadas'));
  for (const e of st.ecs.slice(0, 5)) {
    const li = el('li', 'im-row'), info = el('div', 'im-info');
    info.append(el('b', null, niceHora(e.taken_at)), el('span', 'im-meta', AE[e.kind]?.nombre || 'No sé'));
    info.append(el('span', 'im-meta', (e.taken_by === ME() ? 'La tomaste tú' : 'La tomó ' + who(e.taken_by)) + (e.vomited ? ' · vómito en las 3 h' : '')));
    li.append(info);
    if (e.user_id === ME() || e.taken_by === ME()) li.append(delBtn('Borrar la pastilla del ' + niceHora(e.taken_at), 'del-ec-' + e.id, () => delEc(e)));
    ul.append(li);
  }
  box.append(ul);
  return box;
}

function delBtn(label, fk, fn) {
  const b = el('button', 'link im-del', 'Borrar'); b.type = 'button'; b.setAttribute('aria-label', label); b.dataset.fk = fk;
  b.onclick = fn; return b;
}

function chip(text, on, tap, fk) {
  const b = el('button', 'im-chip', text); b.type = 'button'; b.dataset.fk = fk; b.setAttribute('aria-pressed', String(on));
  b.onclick = () => { tap(); paint(); };
  return b;
}

function field(text, type, value, fk, set, extra = {}) {
  const l = el('label', 'im-field'); l.append(el('span', 'im-lab', text));
  const i = el('input', 'im-in'); i.type = type; i.value = value || ''; i.dataset.fk = fk;
  Object.assign(i, extra);
  i.oninput = () => set(i.value);
  l.append(i);
  return l;
}

function relForm() {
  const d = st.draft;
  const f = el('form', 'im-form'); f.setAttribute('aria-label', 'Anotar relación');
  f.onsubmit = e => { e.preventDefault(); if (!submit.getAttribute('aria-busy')) saveRel(submit); };
  const submit = el('button', 'primary im-btn', 'Guardar relación'); submit.type = 'submit'; submit.dataset.fk = 'save-rel';
  // Al cambiar la fecha puede cambiar la preselección: se redibuja para que lo marcado sea lo que se guarda.
  f.append(field('Fecha', 'date', d.day, 'rel-day', v => d.day = v, { min: '2000-01-01', max: hoy(), onchange: () => { if (d.prot == null && protDefecto(d.day) !== pre) paint(); } }));
  const fs = el('fieldset', 'im-fs'); fs.append(el('legend', 'im-lab', '¿Qué protección hubo?'));
  const chips = el('div', 'im-chips');
  const pre = d.prot ?? protDefecto(d.day);
  for (const k of PROT_KEYS) chips.append(chip(PROTECCION[k], pre === k, () => { d.prot = k; if (k !== 'condon') d.falla = false; }, 'prot-' + k));
  fs.append(chips);
  if (pre === 'condon') {
    const l = el('label', 'im-check'), c = el('input'); c.type = 'checkbox'; c.checked = d.falla; c.dataset.fk = 'rel-falla';
    c.onchange = () => { d.falla = c.checked; };
    l.append(c, document.createTextNode(' Se rompió o se salió'));
    fs.append(l);
  }
  f.append(fs);
  f.append(field('Nota (opcional)', 'text', d.note, 'rel-note', v => d.note = v, { maxLength: 200 }));
  const row = el('div', 'im-acts'), cancel = el('button', 'link', 'Cancelar'); cancel.type = 'button'; cancel.dataset.fk = 'cancel';
  cancel.onclick = () => openForm(null);
  row.append(submit, cancel);
  f.append(row);
  return f;
}

async function saveRel(btn) {
  const d = st.draft;
  if (!d.day || d.day > hoy() || d.day < '2000-01-01') { C.toast('Revisa la fecha'); return; }
  const prot = d.prot ?? protDefecto(d.day);
  const falla = prot === 'condon' && d.falla;
  const protection = falla ? 'ninguna' : prot;
  let note = d.note.trim();
  if (falla) note = note ? note + ' · Falló el condón' : 'Falló el condón';
  await C.busy(btn, async () => { if (await addRel(d.day, protection, note || null)) { resetDraft(); paint(); } });
}

function ecForm() {
  const d = st.draft, now = new Date();
  const f = el('form', 'im-form'); f.setAttribute('aria-label', 'Anotar una pastilla');
  const submit = el('button', 'primary im-btn', 'Guardar pastilla'); submit.type = 'submit'; submit.dataset.fk = 'save-ec';
  f.onsubmit = e => { e.preventDefault(); if (!submit.getAttribute('aria-busy')) saveEc(submit); };
  f.append(field('Fecha y hora', 'datetime-local', d.at, 'ec-at', v => d.at = v, { max: localInput(now) }));
  const kinds = el('fieldset', 'im-fs'); kinds.append(el('legend', 'im-lab', 'Tipo de pastilla'));
  const kc = el('div', 'im-chips');
  for (const k of AE_KEYS) kc.append(chip(AE[k].nombre, d.kind === k, () => d.kind = k, 'kind-' + k));
  kinds.append(kc); f.append(kinds);
  // Relaciones de los últimos 5 días, para saber qué cubre.
  const lim = shift(hoy(), -5), recientes = st.rels.filter(r => r.day >= lim);
  const lab = el('label', 'im-field'); lab.append(el('span', 'im-lab', '¿Para cuál relación?'));
  const sel = el('select', 'im-in'); sel.dataset.fk = 'ec-link';
  sel.append(new Option('Ninguna en especial', ''));
  for (const r of recientes) sel.append(new Option(niceD(r.day) + ' · ' + (PROTECCION[r.protection] || r.protection), String(r.id), false, d.link === String(r.id)));
  sel.onchange = () => { d.link = sel.value; };
  lab.append(sel); f.append(lab);
  const vl = el('label', 'im-check'), vc = el('input'); vc.type = 'checkbox'; vc.checked = d.vomit; vc.dataset.fk = 'ec-vomit';
  vc.onchange = () => { d.vomit = vc.checked; };
  vl.append(vc, document.createTextNode(' Hubo vómito en las 3 horas siguientes')); f.append(vl);
  const by = el('fieldset', 'im-fs'); by.append(el('legend', 'im-lab', '¿Quién la tomó?'));
  const bc = el('div', 'im-chips');
  const p = C.partner();
  if (p) bc.append(chip(p.name || 'Tu pareja', d.by === p.user_id, () => d.by = p.user_id, 'by-p'));
  bc.append(chip('Yo', d.by === ME(), () => d.by = ME(), 'by-me'));
  by.append(bc); f.append(by);
  const row = el('div', 'im-acts'), cancel = el('button', 'link', 'Cancelar'); cancel.type = 'button'; cancel.dataset.fk = 'cancel';
  cancel.onclick = () => openForm(null);
  row.append(submit, cancel); f.append(row);
  return f;
}

async function saveEc(btn) {
  const d = st.draft, at = d.at ? new Date(d.at) : new Date(), now = Date.now();
  if (isNaN(at) || at.getTime() > now + 864e5 || at.getFullYear() < 2000) { C.toast('Revisa la fecha y la hora'); return; }
  await C.busy(btn, async () => {
    if (await addEc({ at: at.toISOString(), kind: d.kind, takenBy: d.by, intimacyId: d.link || null, vomited: d.vomit })) { resetDraft(); paint(); }
  });
}

export async function delRel(r) {
  if (!confirm('¿Borrar esta relación? Las pastillas que la cubrían se quedan sin relación.')) return;
  const { error } = await sb.from('intimacy').delete().eq('id', r.id);
  if (error) needs(error); else C.refreshSoon();
}

export async function delEc(e) {
  if (!confirm('¿Borrar esta pastilla anotada?')) return;
  const { error } = await sb.from('ec_doses').delete().eq('id', e.id);
  if (error) needs(error); else C.refreshSoon();
}

// RLS no deja borrar las pastillas que anotó y tomó la otra persona: se dice claro, sin prometer "todo".
async function delAll(btn) {
  const otra = C.partner()?.name || 'tu pareja';
  if (!confirm(AVISO_BORRAR + ' Las que anotó y tomó ' + otra + ' se quedan: solo ' + otra + ' puede borrarlas. No se puede deshacer.')) return;
  await C.busy(btn, async () => {
    const cid = S.me.couple_id;
    const a = await sb.from('ec_doses').delete().eq('couple_id', cid);
    if (a.error) { needs(a.error); return; }
    const b = await sb.from('intimacy').delete().eq('couple_id', cid);
    if (b.error) { needs(b.error); return; }
    C.toast('Borrado lo que puedes borrar'); C.refreshSoon();
  });
}

// ---------- tarjeta del día (calendario del ciclo) ----------
// Relación y pastilla de un día pasado o de hoy. La ven y la anotan los dos, tenga o no permiso del ciclo.
// Si faltan las tablas, devuelve null y no aparece nada.
const dia = { day: null, open: null, prot: null, falla: false, note: '', kind: 'levonorgestrel', by: '' };
let dayEl = null, dayKey = null;
export function dayBlock(day) {
  if (!S.me || (st.miss.rels && st.miss.ecs)) return null;
  if (dia.day !== day) Object.assign(dia, { day, open: null, prot: null, falla: false, note: '', kind: 'levonorgestrel', by: '' });
  dayKey = day;
  const box = el('section', 'im-card im-day'); box.setAttribute('aria-label', 'Relación y pastilla de este día');
  box.append(el('p', 'im-k', 'Relación y pastilla este día'));
  if (!st.miss.rels) {
    for (const r of st.rels.filter(x => x.day === day)) {
      const info = el('div', 'im-info');
      info.append(el('b', null, '♥ ' + (PROTECCION[r.protection] || r.protection)));
      info.append(el('span', 'im-meta', r.user_id === ME() ? 'La anotaste tú' : 'La anotó ' + who(r.user_id)));
      if (r.note) info.append(el('span', 'im-meta', r.note));
      const row = el('div', 'im-row'); row.append(info);
      if (r.user_id === ME()) row.append(delBtn('Borrar la relación de este día', 'dday-del-rel-' + r.id, () => delRel(r).then(redoDay)));
      box.append(row);
    }
  }
  if (!st.miss.ecs) {
    for (const e of st.ecs.filter(x => diaDe(x.taken_at) === day)) {
      const info = el('div', 'im-info');
      info.append(el('b', null, AE[e.kind]?.nombre || 'No sé'), el('span', 'im-meta', niceHora(e.taken_at)));
      info.append(el('span', 'im-meta', (e.taken_by === ME() ? 'La tomaste tú' : 'La tomó ' + who(e.taken_by)) + (e.vomited ? ' · vómito en las 3 h' : '')));
      const row = el('div', 'im-row'); row.append(info);
      if (e.user_id === ME() || e.taken_by === ME()) row.append(delBtn('Borrar la pastilla de este día', 'dday-del-ec-' + e.id, () => delEc(e).then(redoDay)));
      box.append(row);
    }
  }
  if (!st.miss.rels) box.append(dayToggle('rel', '♥ Anotar relación este día'));
  if (!st.miss.ecs) box.append(dayToggle('ec', 'Anotar pastilla este día'));
  if (dia.open === 'rel' && !st.miss.rels) box.append(dayRelForm(day));
  if (dia.open === 'ec' && !st.miss.ecs) box.append(dayEcForm(day));
  dayEl = box;
  return box;
}
// Vuelve a dibujar la tarjeta en su sitio (conserva el foco por data-fk).
function redoDay() {
  const old = dayEl;
  if (!old || !old.isConnected) return;
  const a = document.activeElement, fk = a && old.contains(a) ? a.dataset.fk : null;
  const nb = dayBlock(dayKey);
  if (nb) { old.replaceWith(nb); if (fk) nb.querySelector(`[data-fk="${fk}"]`)?.focus({ preventScroll: true }); }
  else old.remove();
}
function dayToggle(k, text) {
  const b = el('button', 'primary ghost im-btn', text); b.type = 'button'; b.dataset.fk = 'dday-tg-' + k;
  b.setAttribute('aria-expanded', String(dia.open === k));
  b.onclick = () => {
    dia.open = dia.open === k ? null : k;
    if (dia.open === 'ec') dia.by = holder();
    redoDay();
  };
  return b;
}
function dchip(text, on, tap, fk) {
  const b = el('button', 'im-chip', text); b.type = 'button'; b.dataset.fk = fk; b.setAttribute('aria-pressed', String(on));
  b.onclick = () => { tap(); redoDay(); };
  return b;
}
function dayRelForm(day) {
  const f = el('form', 'im-form'); f.setAttribute('aria-label', 'Anotar relación este día');
  const submit = el('button', 'primary im-btn', 'Guardar relación'); submit.type = 'submit'; submit.dataset.fk = 'dday-save-rel';
  f.onsubmit = e => { e.preventDefault(); if (!submit.getAttribute('aria-busy')) saveRelDay(submit, day); };
  const fs = el('fieldset', 'im-fs'); fs.append(el('legend', 'im-lab', '¿Qué protección hubo?'));
  const chips = el('div', 'im-chips');
  const pre = dia.prot ?? protDefecto(day);
  for (const k of PROT_KEYS) chips.append(dchip(PROTECCION[k], pre === k, () => { dia.prot = k; if (k !== 'condon') dia.falla = false; }, 'dday-prot-' + k));
  fs.append(chips);
  if (pre === 'condon') {
    const l = el('label', 'im-check'), c = el('input'); c.type = 'checkbox'; c.checked = dia.falla; c.dataset.fk = 'dday-falla';
    c.onchange = () => { dia.falla = c.checked; };
    l.append(c, document.createTextNode(' Se rompió o se salió'));
    fs.append(l);
  }
  f.append(fs, field('Nota (opcional)', 'text', dia.note, 'dday-note', v => dia.note = v, { maxLength: 200 }));
  const row = el('div', 'im-acts'), cancel = el('button', 'link', 'Cancelar'); cancel.type = 'button'; cancel.dataset.fk = 'dday-cancel';
  cancel.onclick = () => { dia.open = null; redoDay(); };
  row.append(submit, cancel); f.append(row);
  return f;
}
async function saveRelDay(btn, day) {
  const prot = dia.prot ?? protDefecto(day);
  const falla = prot === 'condon' && dia.falla;
  const protection = falla ? 'ninguna' : prot;
  let note = dia.note.trim();
  if (falla) note = note ? note + ' · Falló el condón' : 'Falló el condón';
  await C.busy(btn, async () => { if (await addRel(day, protection, note || null)) { dia.open = null; dia.note = ''; redoDay(); } });
}
function dayEcForm(day) {
  const f = el('form', 'im-form'); f.setAttribute('aria-label', 'Anotar pastilla este día');
  const submit = el('button', 'primary im-btn', 'Guardar pastilla'); submit.type = 'submit'; submit.dataset.fk = 'dday-save-ec';
  f.onsubmit = e => { e.preventDefault(); if (!submit.getAttribute('aria-busy')) saveEcDay(submit, day); };
  const kinds = el('fieldset', 'im-fs'); kinds.append(el('legend', 'im-lab', 'Tipo de pastilla'));
  const kc = el('div', 'im-chips');
  for (const k of AE_KEYS) kc.append(dchip(AE[k].nombre, dia.kind === k, () => dia.kind = k, 'dday-kind-' + k));
  kinds.append(kc);
  const by = el('fieldset', 'im-fs'); by.append(el('legend', 'im-lab', '¿Quién la tomó?'));
  const bc = el('div', 'im-chips'), p = C.partner();
  if (p) bc.append(dchip(p.name || 'Tu pareja', dia.by === p.user_id, () => dia.by = p.user_id, 'dday-by-p'));
  bc.append(dchip('Yo', dia.by === ME(), () => dia.by = ME(), 'dday-by-me'));
  by.append(bc);
  const row = el('div', 'im-acts'), cancel = el('button', 'link', 'Cancelar'); cancel.type = 'button'; cancel.dataset.fk = 'dday-cancel';
  cancel.onclick = () => { dia.open = null; redoDay(); };
  row.append(submit, cancel);
  f.append(kinds, by, row);
  return f;
}
async function saveEcDay(btn, day) {
  const rel = st.rels.find(r => r.day === day && SIN_PROTECCION.has(r.protection)) || st.rels.find(r => r.day === day) || null;
  await C.busy(btn, async () => {
    if (await addEc({ day, kind: dia.kind, takenBy: dia.by || holder(), intimacyId: rel ? rel.id : null })) { dia.open = null; redoDay(); }
  });
}
