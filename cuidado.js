// Cuidado: "Mi manual de uso" y "Check-in semanal". La base (RLS) decide qué se puede leer.
import * as F from './cuidado2.js';
import { gate, weekKey, isMissing, featHead } from './cuidado2.js';

export const TABLES = ['manuals', 'checkins', ...F.TABLES];
let C, sb, S, $, el;
const FIELDS = [['calma', 'Lo que me calma'], ['molesta', 'Lo que me molesta'], ['consuelo', 'Cómo me gusta que me consuelen'], ['comida', 'Mi comida favorita']];
const QS = [['semana', '¿Qué tal tu semana?'], ['necesito', '¿Qué necesitas de mí?'], ['agradezco', '¿Qué agradeces?']];
const fail = e => C.toast(isMissing(e) ? 'Esta parte aún se está preparando' : C.errText(e));

// Formulario: una vez armado no se vuelve a tocar (para no borrar lo que se escribe).
function form(root, defs, tag, max, btnText, onSave) {
  const f = el('form'), ins = {};
  for (const [k, label] of defs) {
    const base = root.id === 'ckMine' ? 'chk' : root.id;
    const l = el('label', null, label); l.htmlFor = base + '-' + k;
    const i = el(tag === 'input' ? 'input' : 'textarea'); i.id = base + '-' + k; i.maxLength = max;
    if (tag === 'input') i.type = 'text'; else i.rows = 3;
    i.oninput = () => { i.dataset.dirty = '1'; };
    f.append(l, i); ins[k] = i;
  }
  const b = el('button', 'primary', btnText); b.type = 'submit';
  f.append(b);
  f.onsubmit = async e => {
    e.preventDefault();
    const v = {};
    for (const [k] of defs) v[k] = ins[k].value.trim();
    const falta = Object.entries(v).find(([, x]) => !x);
    if (defs !== FIELDS && falta) { C.toast('Contesta las 3 preguntas'); ins[falta[0]].focus(); return; }
    if (defs === FIELDS && !Object.values(v).some(Boolean)) { C.toast('Escribe al menos una cosa'); ins[defs[0][0]].focus(); return; }
    await C.busy(b, async () => { if (await onSave(v)) { for (const k in ins) { delete ins[k].dataset.dirty; delete ins[k].dataset.typed; } C.toast('Guardado', 'i-check'); C.refreshSoon(); } });
  };
  root.append(f);
  return ins;
}
function fill(ins, row) { for (const k in ins) if (!ins[k].dataset.dirty && document.activeElement !== ins[k]) ins[k].value = row ? row[k] || '' : ''; }

let mMine, mIns, cIns, mThem, cThem, cHead, cMine, mGate, cGate, off = false;

export function setup(ctx) {
  C = ctx; ({ sb, S, $, el } = ctx); F.setup(ctx);
  const mb = mGate = gate($('manualBody')), cb = cGate = gate($('checkinBody')); mb.id = 'mnlBox'; cb.id = 'chk';
  mb.append(el('p', 'hint', 'Frases cortas para saber cómo cuidarse. Solo cada quien edita el suyo.'));
  featHead(mb, 'i-book');
  mThem = el('div', 'box'); mb.append(mThem);
  mMine = el('details', 'secBox mnlMine'); mMine.id = 'mnl'; mMine.append(el('summary', null, 'Mi manual')); mb.append(mMine);
  mIns = form(mMine, FIELDS, 'input', 200, 'Guardar mi manual', async v => {
    const { error } = await sb.from('manuals').upsert({ user_id: S.user.id, couple_id: S.me.couple_id, ...v }, { onConflict: 'user_id' });
    if (error) { fail(error); return false; } return true;
  });
  cHead = el('p', 'hint'); cb.append(cHead); featHead(cb, 'i-checkin');
  cMine = el('details', 'secBox ckEdit'); cMine.id = 'ckMine'; cMine.append(el('summary', null, 'Mi check-in')); cb.append(cMine);
  cIns = form(cMine, QS, 'textarea', 400, 'Guardar mi check-in', async v => {
    const { error } = await sb.from('checkins').upsert({ user_id: S.user.id, couple_id: S.me.couple_id, week: weekKey(), ...v }, { onConflict: 'user_id,week' });
    if (error) { fail(error); return false; } return true;
  });
  cThem = el('div', 'box'); cb.append(cThem);
}

export async function load() {
  const w = weekKey();
  const [m, c] = await Promise.all([
    sb.from('manuals').select('*').eq('couple_id', S.me.couple_id),
    sb.from('checkins').select('*').eq('couple_id', S.me.couple_id).eq('week', w),
  ]);
  const err = m.error || c.error;
  if (!err) { S.cuidado = { manuals: m.data || [], checkins: c.data || [], week: w }; off = false; }
  // Si falla la red se conserva lo que ya había; solo si falta la tabla se muestra el aviso.
  else if (isMissing(err)) { S.cuidado = null; off = false; }
  else off = true;
  await F.load();
}

function card(box, title, rows, emptyText) {
  box.replaceChildren(el('h3', 'sub', title));
  if (!rows) { box.append(el('p', 'hint', emptyText)); return; }
  const g = el('div', 'mnl');
  for (const [label, text] of rows) {
    const d = el('div'); d.append(el('small', null, label), text ? document.createTextNode(text) : el('span', 'none', '—')); g.append(d);
  }
  box.append(g);
}

export function render() {
  F.render();
  mGate.gate(!!S.cuidado, off); cGate.gate(!!S.cuidado, off);
  if (!S.cuidado || !S.members.length) return;
  const p = C.partner(), pn = p ? p.name : 'Tu pareja';
  const { manuals, checkins, week } = S.cuidado;
  const mine = manuals.find(r => r.user_id === S.user.id), theirs = p && manuals.find(r => r.user_id === p.user_id);
  fill(mIns, mine);
  if (!mMine.dataset.set) { mMine.dataset.set = '1'; mMine.open = !(mine && FIELDS.some(([k]) => mine[k])); }
  card(mThem, 'Manual de ' + pn, theirs && FIELDS.some(([k]) => theirs[k]) ? FIELDS.map(([k, l]) => [l, theirs[k]]) : null, pn + ' aún no llena su manual.');
  const my = checkins.find(r => r.user_id === S.user.id), their = p && checkins.find(r => r.user_id === p.user_id);
  const d = new Date(+week.slice(0, 4), +week.slice(5, 7) - 1, +week.slice(8, 10));
  cHead.textContent = 'Semana del lunes ' + d.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' }) + '. Lo de ' + pn + ' se ve cuando tú contestes.';
  fill(cIns, my);
  // Al abrir: si ya contestaste, primero se lee lo de tu pareja y lo tuyo queda plegado.
  if (!cMine.dataset.set) { cMine.dataset.set = '1'; cMine.open = !my; if (my) cMine.before(cThem); else cMine.after(cThem); }
  cIns.semana.form.querySelector('button').textContent = my ? 'Actualizar mi check-in' : 'Guardar mi check-in';
  card(cThem, 'Check-in de ' + pn, their ? QS.map(([k, l]) => [l, their[k]]) : null,
    my ? pn + ' aún no contesta esta semana.' : 'Contesta el tuyo para ver si ' + pn + ' ya contestó.');
}
