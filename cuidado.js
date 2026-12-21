// Cuidado: "Mi manual de uso" y "Check-in semanal". La base (RLS) decide qué se puede leer.
import { TIME_ZONE } from './config.js';

export const TABLES = ['manuals', 'checkins'];
let C, sb, S, $, el;
const FIELDS = [['calma', 'Lo que me calma'], ['molesta', 'Lo que me molesta'], ['consuelo', 'Cómo me gusta que me consuelen'], ['comida', 'Mi comida favorita']];
const QS = [['semana', '¿Qué tal tu semana?'], ['necesito', '¿Qué necesitas de mí?'], ['agradezco', '¿Qué agradeces?']];
const fail = e => C.toast(C.errText(e));

// Lunes de esta semana en America/Monterrey (clave de la semana).
export function weekKey() {
  const t = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
  const d = new Date(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10));
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Formulario: una vez armado no se vuelve a tocar (para no borrar lo que se escribe).
function form(root, defs, tag, max, btnText, onSave) {
  const f = el('form'), ins = {};
  for (const [k, label] of defs) {
    const l = el('label', null, label); l.htmlFor = root.id + '-' + k;
    const i = el(tag === 'input' ? 'input' : 'textarea'); i.id = root.id + '-' + k; i.maxLength = max;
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
    if (defs !== FIELDS && Object.values(v).some(x => !x)) { C.toast('Contesta las 3 preguntas'); return; }
    await C.busy(b, async () => { if (await onSave(v)) { for (const k in ins) delete ins[k].dataset.dirty; C.toast('Guardado'); C.refreshSoon(); } });
  };
  root.append(f);
  return ins;
}
function fill(ins, row) { for (const k in ins) if (!ins[k].dataset.dirty && document.activeElement !== ins[k]) ins[k].value = row ? row[k] || '' : ''; }

let mIns, cIns, mThem, cThem, cHead;

export function setup(ctx) {
  C = ctx; ({ sb, S, $, el } = ctx);
  const mb = $('manualBody'), cb = $('checkinBody');
  mb.append(el('p', 'hint', 'Frases cortas para que tu pareja sepa cómo cuidarte. Solo tú editas la tuya.'));
  mIns = form(mb, FIELDS, 'input', 200, 'Guardar mi manual', async v => {
    const { error } = await sb.from('manuals').upsert({ user_id: S.user.id, couple_id: S.me.couple_id, ...v }, { onConflict: 'user_id' });
    if (error) { fail(error); return false; } return true;
  });
  mThem = el('div', 'box'); mb.append(mThem);
  cHead = el('p', 'cc-week'); cb.append(cHead);
  cIns = form(cb, QS, 'textarea', 400, 'Guardar mi check-in', async v => {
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
  S.cuidado = m.error || c.error ? null : { manuals: m.data || [], checkins: c.data || [], week: w };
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
  if (!S.cuidado || !S.members.length) return;
  const p = C.partner(), pn = p ? p.name : 'Tu pareja';
  const { manuals, checkins, week } = S.cuidado;
  const mine = manuals.find(r => r.user_id === S.user.id), theirs = p && manuals.find(r => r.user_id === p.user_id);
  fill(mIns, mine);
  card(mThem, 'Manual de ' + pn, theirs && FIELDS.some(([k]) => theirs[k]) ? FIELDS.map(([k, l]) => [l, theirs[k]]) : null, pn + ' aún no llena su manual.');
  const my = checkins.find(r => r.user_id === S.user.id), their = p && checkins.find(r => r.user_id === p.user_id);
  const d = new Date(+week.slice(0, 4), +week.slice(5, 7) - 1, +week.slice(8, 10));
  cHead.textContent = 'Semana del lunes ' + d.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' }) + '. Lo de ' + pn + ' se ve cuando tú contestes.';
  fill(cIns, my);
  card(cThem, 'Check-in de ' + pn, their ? QS.map(([k, l]) => [l, their[k]]) : null,
    my ? pn + ' aún no contesta esta semana.' : 'Contesta el tuyo para ver si ' + pn + ' ya contestó.');
}
