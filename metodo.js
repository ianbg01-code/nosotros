// Métodos anticonceptivos: qué usa cada quien, desde cuándo y si la pareja lo ve. Textos y reglas en metodo-content.js.
// La app no es método anticonceptivo: todo lo que sale aquí son cálculos y registros, no protección.
import { TIME_ZONE } from './config.js';
import { isMissing } from './cuidado2.js';
import { holder } from './cycle.js';
import { METODOS, MODO, AVISO, activos, modoSugerido, resumenPareja, proteccionDe } from './metodo-content.js';

export const TABLES = ['contraception'];
let C, sb, S, $, el;
const MISSING = 'Esta parte aún se está preparando. Vuelve en un ratito.';
const DAYF = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });
const hoy = () => DAYF.format(new Date());
const niceD = s => new Date(s + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
const ME = () => S.user.id;
const PARA = [['ella', 'Ella'], ['el', 'Él'], ['ambos', 'Ambos']];
const RLS_MSG = 'Para anotar un método de tu pareja, ella tiene que activar Compartir y Permitir que anotes en su Ciclo.';
const AVISO_BORRAR = '¿Borrar este método? Se quita del registro. No se puede deshacer.';

// Estado. El borrador del formulario sobrevive a los redibujos en vivo.
const blank = () => ({ about: 'me', para: 'ella', method: null, since: '', note: '' });
const st = { rows: [], miss: false, form: false, draft: blank(), focus: null, histOpen: false, detOpen: new Set() };
const partner = () => (C.partner() || null);
const isRlsErr = e => /row-level security|42501|violates/i.test(((e && e.code) || '') + ' ' + ((e && e.message) || ''));
const needs = e => isMissing(e) ? C.toast(MISSING) : isRlsErr(e) ? C.toast(RLS_MSG) : C.toast(C.errText(e));
// Filas de una persona (uid). La pareja solo ve lo que ella marcó como visible (la RLS también lo cuida).
const rowsOf = uid => st.rows.filter(r => r.about === uid);
const visiblesDePareja = () => st.rows.filter(r => r.about === ME() || r.visible);

export function setup(ctx) { C = ctx; ({ sb, S, $, el } = ctx); }

export async function load() {
  const { data, error } = await sb.from('contraception').select('*').eq('couple_id', S.me.couple_id).order('since', { ascending: false }).limit(200);
  if (!error) { st.rows = data || []; st.miss = false; }
  else if (isMissing(error)) { st.rows = []; st.miss = true; }
  else console.warn('[metodo]', error); // otro error: se conserva lo que ya había
}

// Modo sugerido para la dueña del ciclo (solo texto; no cambia ajustes del ciclo).
export function sugerencia() {
  const dueña = holder();
  return modoSugerido(rowsOf(dueña), hoy());
}

// Protección para preseleccionar al anotar una relación: 'condon' | 'hormonal' | 'diu' | null.
export function proteccionPorDefecto(dia) {
  return proteccionDe(visiblesDePareja(), dia || hoy()); // el método que había ese día, no el de hoy
}

export function render() {
  const box = $('metodoBody');
  if (!box || !S.me) return;
  const a = document.activeElement;
  if (a && box.contains(a) && a.matches('input:not([type=checkbox]),select,textarea')) return; // no interrumpir mientras escribe
  paint();
}

// Redibuja y devuelve el foco al control que lo tenía (por data-fk).
function paint() {
  const box = $('metodoBody'), a = document.activeElement;
  const fk = a && box.contains(a) && a.dataset.fk ? a.dataset.fk : null;
  box.replaceChildren();
  build(box);
  const sel = st.focus || (fk ? `[data-fk="${fk}"]` : null);
  st.focus = null;
  if (sel) box.querySelector(sel)?.focus({ preventScroll: true });
}

function build(box) {
  const card = el('section', 'glass me-sec');
  card.setAttribute('aria-labelledby', 'meTitle');
  const h = el('h2', 'me-title', 'Métodos anticonceptivos'); h.id = 'meTitle';
  card.append(h);
  if (st.miss) card.append(el('p', 'hint notice', MISSING));
  else {
    card.append(activeCard(ME(), 'Tú'));
    const p = partner();
    if (p) card.append(activeCard(p.user_id, p.name || 'Tu pareja', true));
    const sug = suggestion();
    if (sug) card.append(el('p', 'me-lead', sug));
    card.append(addFold());
    card.append(historyFold());
  }
  card.append(catalogFold()); // texto fijo: se ve aunque falte la tabla
  card.append(el('p', 'hint me-aviso', AVISO));
  card.append(el('p', 'hint me-fuente', 'Cifras del documento de referencia (sección 7); puede haber otros efectos. El uso típico es una estimación.'));
  box.append(card);
}

// Tarjeta de los métodos activos de una persona.
function activeCard(uid, nombre, esPareja = false) {
  const c = el('section', 'me-card');
  c.append(el('p', 'me-k', nombre));
  const act = activos(esPareja ? rowsOf(uid).filter(r => r.visible || r.added_by === ME()) : rowsOf(uid), hoy()).filter(r => r.method !== 'ninguno');
  if (!act.length) { c.append(el('p', 'me-meta', esPareja ? 'Sin método visible.' : 'Sin método anotado.')); return c; }
  const ul = el('ul', 'me-list me-rows');
  for (const r of act) ul.append(methodRow(r, esPareja));
  c.append(ul);
  return c;
}

function methodRow(r, esPareja) {
  const li = el('li', 'me-row'), info = el('div', 'me-info');
  info.append(el('b', null, METODOS[r.method]?.nombre || r.method));
  const meta = r.since ? ['desde ' + niceD(r.since)] : [];
  if (esPareja) meta.push(r.added_by === ME() ? 'lo anotaste tú' : 'lo anotó ' + (C.nameOf(r.added_by) || 'tu pareja'));
  info.append(el('span', 'me-meta', meta.join(' · ')));
  if (r.note) info.append(el('span', 'me-meta', r.note));
  info.append(detalles(r));
  li.append(info);
  const mio = r.about === ME() || r.added_by === ME();
  if (mio) {
    const acts = el('div', 'me-acts');
    const p = partner();
    if (r.about === ME() && p) acts.append(btn(r.visible ? 'Dejar de mostrárselo a ' + (p.name || 'tu pareja') : 'Que ' + (p.name || 'tu pareja') + ' lo vea', 'vis-' + r.id, () => setVisible(r), 'ghost'));
    acts.append(btn(esPareja ? 'Ya no se usa' : 'Ya no lo uso', 'end-' + r.id, () => endIt(r), 'ghost'));
    acts.append(btn('Borrar', 'del-' + r.id, () => delIt(r), 'link me-danger'));
    li.append(acts);
  }
  return li;
}

// "Ver detalles" de un método activo: cifras del documento, ITS, efecto en el calendario y notas.
// Una cifra null no muestra su línea. Lo abierto se recuerda entre redibujos.
function detalles(r, titulo) {
  const m = METODOS[r.method];
  const d = el('details', 'me-det');
  d.open = st.detOpen.has(r.id);
  d.ontoggle = () => { if (d.open) st.detOpen.add(r.id); else st.detOpen.delete(r.id); };
  const sm = el('summary', null, titulo || 'Ver detalles'); sm.dataset.fk = 'det-' + r.id;
  if (!titulo) sm.setAttribute('aria-label', 'Ver detalles de ' + (m?.nombre || r.method)); // distinguibles con lector de pantalla
  d.append(sm);
  if (!m) return d;
  const body = el('div', 'me-det-body');
  const cifras = [['uso perfecto', m.fallaPerfecto], ['uso típico' + (m.estimacionTipico ? ' (estimado)' : ''), m.fallaTipico]].filter(c => c[1] != null);
  if (cifras.length) {
    const g = el('div', 'me-stats');
    for (const [k, v] of cifras) { const t = el('p', 'me-stat'); t.append(el('b', null, v), el('span', null, k)); g.append(t); }
    body.append(el('p', 'me-det-p', 'Embarazos en el primer año'), g);
  }
  if (r.method !== 'otro') { // de "Otro" no se sabe nada: no se afirma si protege ni qué hace en el calendario
    body.append(el('p', 'me-its' + (m.protegeITS ? ' si' : ''), (m.protegeITS ? 'Protege' : 'No protege') + ' de infecciones de transmisión sexual'));
    body.append(el('p', 'me-det-p', 'En el calendario: ' + (m.modoCalendario === MODO.HORMONAL ? 'la ventana fértil no aplica.' : 'el calendario sigue su ciclo.')));
  }
  if (m.efectos?.length) {
    const ul = el('ul', 'me-det-list me-efectos');
    for (const n of m.efectos) ul.append(el('li', null, n));
    body.append(el('p', 'me-det-p me-det-k', 'Efectos secundarios y riesgos'), ul);
  }
  if (m.notas?.length) {
    const ul = el('ul', 'me-det-list');
    for (const n of m.notas) ul.append(el('li', null, n));
    body.append(ul);
  }
  d.append(body);
  return d;
}

// Lista de consulta: todos los métodos, se usen o no.
function catalogFold() {
  const d = el('details', 'me-fold'); d.open = st.detOpen.has('cat');
  d.ontoggle = () => { d.open ? st.detOpen.add('cat') : st.detOpen.delete('cat'); };
  const sm = el('summary', null, 'Conocer todos los métodos'); sm.dataset.fk = 'cat';
  d.append(sm);
  for (const k of Object.keys(METODOS)) if (k !== 'otro' && k !== 'ninguno') d.append(detalles({ id: 'cat-' + k, method: k }, METODOS[k].nombre));
  return d;
}

// Sugerencia para la dueña del ciclo cuando lo mira ella y tiene un método hormonal activo.
function suggestion() {
  if (holder() !== ME()) return null;
  const hormonal = activos(rowsOf(ME()), hoy()).some(r => METODOS[r.method]?.hormonal);
  return hormonal && sugerencia() === 'hormonal' ? 'Con este método conviene poner el calendario en modo hormonal.' : null;
}

function addFold() {
  const d = el('details', 'me-fold'); d.open = st.form; d.ontoggle = () => { if (st.form !== d.open) { st.form = d.open; paint(); } };
  const sm = el('summary', null, 'Agregar método'); sm.dataset.fk = 'add';
  d.append(sm);
  if (st.form) d.append(addForm());
  return d;
}

function chip(text, on, tap, fk) {
  const b = el('button', 'me-chip', text); b.type = 'button'; b.dataset.fk = fk; b.setAttribute('aria-pressed', String(on));
  b.onclick = () => { tap(); paint(); };
  return b;
}

function addForm() {
  const d = st.draft, p = partner();
  const f = el('form', 'me-form'); f.setAttribute('aria-label', 'Agregar método');
  const submit = el('button', 'primary me-btn', 'Guardar método'); submit.type = 'submit'; submit.dataset.fk = 'save';
  f.onsubmit = e => { e.preventDefault(); if (!submit.getAttribute('aria-busy')) save(submit); };

  // ¿De quién es?
  const fsA = el('fieldset', 'me-fs'); fsA.append(el('legend', 'me-lab', '¿De quién es?'));
  const cA = el('div', 'me-chips');
  cA.append(chip('Mío', d.about === 'me', () => d.about = 'me', 'about-me'));
  if (p) cA.append(chip('De ' + (p.name || 'mi pareja'), d.about === 'p', () => { d.about = 'p'; d.method = null; }, 'about-p'));
  fsA.append(cA); f.append(fsA);
  if (d.about === 'p') f.append(el('p', 'me-meta', 'Solo se puede si ella activó Compartir y Permitir que anotes en su Ciclo.'));

  // Método para: ella / él / ambos (filtra los chips de método).
  const fsP = el('fieldset', 'me-fs'); fsP.append(el('legend', 'me-lab', 'Método para'));
  const cP = el('div', 'me-chips');
  for (const [k, t] of PARA) cP.append(chip(t, d.para === k, () => { d.para = k; d.method = null; }, 'para-' + k));
  fsP.append(cP); f.append(fsP);

  const fsM = el('fieldset', 'me-fs'); fsM.append(el('legend', 'me-lab', 'Método'));
  const cM = el('div', 'me-chips');
  for (const [k, m] of Object.entries(METODOS)) {
    if (k === 'ninguno' || m.quien !== d.para) continue;
    cM.append(chip(m.nombre, d.method === k, () => d.method = k, 'm-' + k));
  }
  fsM.append(cM); f.append(fsM);

  f.append(field('Desde cuándo', 'date', d.since || hoy(), 'since', v => d.since = v, { min: '2000-01-01', max: hoy() }));
  f.append(field('Nota (opcional)', 'text', d.note, 'note', v => d.note = v, { maxLength: 200 }));

  const row = el('div', 'me-acts'), cancel = el('button', 'link', 'Cancelar'); cancel.type = 'button'; cancel.dataset.fk = 'cancel';
  cancel.onclick = () => { st.draft = blank(); st.form = false; paint(); };
  row.append(submit, cancel); f.append(row);
  return f;
}

function field(text, type, value, fk, set, extra = {}) {
  const l = el('label', 'me-field'); l.append(el('span', 'me-lab', text));
  const i = el('input', 'me-in'); i.type = type; i.value = value || ''; i.dataset.fk = fk;
  Object.assign(i, extra);
  i.oninput = () => set(i.value);
  l.append(i);
  return l;
}

async function save(btn) {
  const d = st.draft;
  if (!d.method) { C.toast('Elige un método'); return; }
  const p = partner();
  const about = d.about === 'p' && p ? p.user_id : ME();
  const since = d.since || hoy();
  if (since > hoy() || since < '2000-01-01') { C.toast('Revisa la fecha'); return; }
  await C.busy(btn, async () => {
    const { error } = await sb.from('contraception').insert({
      couple_id: S.me.couple_id, about, added_by: ME(), method: d.method, since, visible: false, note: d.note.trim() || null
    });
    if (error) { needs(error); return; }
    C.toast('Anotado', 'i-heart-o'); st.draft = blank(); st.form = false; paint(); C.refreshSoon();
  });
}

async function setVisible(r) {
  const { error } = await sb.from('contraception').update({ visible: !r.visible }).eq('id', r.id);
  if (error) needs(error); else C.refreshSoon();
}

// "Ya no lo uso": la pareja que lo anotó lo marca como terminado hoy.
async function endIt(r) {
  const { error } = await sb.from('contraception').update({ until: hoy() }).eq('id', r.id);
  if (error) needs(error); else C.refreshSoon();
}

async function delIt(r) {
  if (!confirm(AVISO_BORRAR)) return;
  const { error } = await sb.from('contraception').delete().eq('id', r.id);
  if (error) needs(error); else C.refreshSoon();
}

function historyFold() {
  const d = el('details', 'me-fold'); d.open = st.histOpen; d.ontoggle = () => { st.histOpen = d.open; };
  const sm = el('summary', null, 'Historial'); sm.dataset.fk = 'hist';
  const ul = el('ul', 'me-list me-rows');
  const viejos = st.rows.filter(r => !activos([r], hoy()).length);
  if (!viejos.length) ul.append(el('li', 'me-meta', 'Aún no hay métodos terminados.'));
  for (const r of viejos) {
    const li = el('li', 'me-row'), info = el('div', 'me-info');
    const quien = r.about === ME() ? 'Tuyo' : (C.nameOf(r.about) || 'Pareja');
    info.append(el('b', null, (METODOS[r.method]?.nombre || r.method) + ' · ' + quien));
    info.append(el('span', 'me-meta', (r.since ? niceD(r.since) : 'Sin fecha') + (r.until ? ' al ' + niceD(r.until) : '')));
    li.append(info);
    if (r.about === ME() || r.added_by === ME()) li.append(btn('Borrar', 'del-' + r.id, () => delIt(r), 'link me-danger'));
    ul.append(li);
  }
  d.append(sm, ul);
  return d;
}

function btn(text, fk, fn, cls = '') {
  const b = el('button', 'me-btn-sm ' + cls, text); b.type = 'button'; b.dataset.fk = fk; b.onclick = fn;
  return b;
}
