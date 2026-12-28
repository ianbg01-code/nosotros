// Funciones útiles: próxima vez que se ven, lista compartida, cuentas, guardar fotos y respaldo.
import { TIME_ZONE } from './config.js';
import { parseMoney, MONEY_HELP } from './cuidado2.js';
// Fecha elegida (YYYY-MM-DD): vacía o futura = hoy.
const pickDay = v => { const t = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date()); return /^\d{4}-\d{2}-\d{2}$/.test(v) && v <= t ? v : t; };

export const TABLES = ['expenses'];
let C, sb, S, $, el;
const ME = () => S.user.id;
const money = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
const fail = e => C.toast(C.errText(e));

export function setup(ctx) {
  C = ctx; ({ sb, S, $, el } = ctx);
  bindMeet(); bindShop(); bindMoney(); bindSave(); bindBackup();
  setInterval(renderMeet, 30000);
}

export async function load() {
  const r = await sb.from('expenses').select('*').eq('couple_id', S.me.couple_id).order('spent_on', { ascending: false }).order('id', { ascending: false }).limit(500);
  if (r.error) { S.expenses = null; if (!/PGRST20|42P01|schema cache|does not exist|Could not find/i.test((r.error.code || '') + r.error.message)) throw r.error; return; }
  S.expenses = r.data || [];
}
export function render() { renderMeet(); renderShop(); renderMoney(); }
const needs4 = () => { C.toast('Esta parte aún se está preparando'); };

// ---------- próxima vez que se ven ----------
function renderMeet() {
  const card = $('meetCard'), at = S.couple && S.couple.meet_at ? new Date(S.couple.meet_at) : null;
  const left = at ? at - Date.now() : 0;
  card.hidden = !at || left < -12 * 3600e3;
  const row = $('meetRowTxt');
  if (card.hidden) { if (row) row.textContent = 'Pon la fecha y aparece la cuenta regresiva'; return; }
  const m = Math.max(0, Math.ceil(left / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  $('meetKicker').textContent = left > 0 ? 'Nos vemos en' : 'Hoy nos vemos';
  $('meetCount').textContent = left <= 0 ? '¡Ya casi! 💞' : d ? d + ' d ' + h + ' h' : h ? h + ' h ' + mm + ' min' : mm + ' min';
  const when = at.toLocaleString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  $('meetNote').textContent = (S.couple.meet_note ? S.couple.meet_note + ' · ' : '') + when;
  if (row) row.textContent = $('meetCount').textContent + ' · ' + when;
  card.setAttribute('aria-label', 'Próxima vez que se ven: ' + $('meetCount').textContent + ', ' + when + '. Cambiar');
}
const toLocalInput = d => { const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); };
function bindMeet() {
  $('meetCard').onclick = () => C.openSheet('meet');
  new MutationObserver(() => {
    if (!$('p-meet').classList.contains('on')) return;
    const at = S.couple && S.couple.meet_at;
    $('meetAt').value = at ? toLocalInput(new Date(at)) : '';
    $('meetNoteIn').value = S.couple && S.couple.meet_note || '';
    $('meetClear').hidden = !at;
  }).observe($('p-meet'), { attributes: true });
  const save = async (meet_at, meet_note) => {
    const { error } = await sb.from('couples').update({ meet_at, meet_note }).eq('id', S.me.couple_id);
    if (error) { /column .*meet/i.test(error.message) ? needs4() : fail(error); return false; }
    S.couple.meet_at = meet_at; S.couple.meet_note = meet_note; renderMeet(); C.refreshSoon(); return true;
  };
  $('meetForm').onsubmit = async e => {
    e.preventDefault();
    const d = new Date($('meetAt').value);
    if (isNaN(d) || d < Date.now()) { C.toast('Elige un día y hora que todavía no pasen'); return; }
    if (!await C.busy($('meetForm').querySelector('button'), () => save(d.toISOString(), $('meetNoteIn').value.trim() || null))) return;
    C.closeSheet(); C.toast('Cuenta regresiva lista 💞');
    C.notify('Puso la fecha para verse 💞', 'nos-vemos');
  };
  $('meetClear').onclick = async () => { if (await save(null, null)) { C.closeSheet(); C.toast('Fecha quitada'); } };
}

// ---------- lista compartida ----------
function renderShop() {
  const ul = $('shopList'); ul.replaceChildren();
  const items = S.plans.filter(p => p.kind === 'compra');
  const todo = items.filter(p => !p.done_on), done = items.filter(p => p.done_on);
  for (const p of [...todo, ...done]) {
    const li = el('li', p.done_on ? 'done' : ''), ck = el('button', 'ck');
    ck.type = 'button'; ck.innerHTML = '<svg aria-hidden="true"><use href="#i-check"/></svg>';
    ck.setAttribute('aria-pressed', !!p.done_on); ck.setAttribute('aria-label', (p.done_on ? 'Comprado: ' : 'Marcar: ') + p.title);
    ck.onclick = async () => {
      ck.setAttribute('aria-pressed', !p.done_on);
      const { error } = await sb.from('plans').update({ done_on: p.done_on ? null : today() }).eq('id', p.id);
      if (error) fail(error); else C.refreshSoon();
    };
    const t = el('div', 't', p.title); t.append(el('small', null, (p.user_id === ME() ? 'Lo agregaste tú' : 'Lo agregó ' + C.nameOf(p.user_id))));
    li.append(ck, t); ul.append(li);
  }
  if (!items.length) ul.append(el('li', 'none', 'Súper, farmacia, pendientes de la casa… lo ven los dos al momento.'));
  $('shopClear').hidden = !done.length;
}
function bindShop() {
  $('shopForm').onsubmit = async e => {
    e.preventDefault();
    const title = $('shopText').value.trim(); if (!title) return;
    const { error } = await C.busy($('shopForm').querySelector('button'), () => sb.from('plans').insert({ couple_id: S.me.couple_id, user_id: ME(), title, kind: 'compra' }));
    if (error) { /kind_check/i.test(error.message) ? needs4() : fail(error); return; }
    $('shopText').value = ''; $('shopText').focus(); C.refreshSoon();
  };
  $('shopClear').onclick = async () => {
    const { error } = await sb.from('plans').delete().eq('couple_id', S.me.couple_id).eq('kind', 'compra').not('done_on', 'is', null);
    if (error) fail(error); else { C.toast('Lista limpia ✨'); C.refreshSoon(); }
  };
}

// ---------- cuentas ----------
function owed(x) { const part = x.split === 'mitad' ? x.amount / 2 : +x.amount; return x.paid_by === ME() ? part : -part; }
function renderMoney() {
  const box = $('balance'), list = $('moneyList'), old = $('moneyOld'); box.replaceChildren(); list.replaceChildren(); old.replaceChildren();
  if (S.expenses === null) { box.append(el('p', 'hint notice', 'Esta parte aún se está preparando. Vuelve en un ratito.')); return; }
  const p = C.partner(), pn = p ? p.name : 'tu pareja';
  $('mPaidThem').textContent = p ? p.name : 'Mi pareja';
  const open = S.expenses.filter(x => !x.settled), net = Math.round(open.reduce((a, x) => a + owed(x), 0) * 100) / 100;
  box.className = 'balance' + (net > 0 ? ' plus' : net < 0 ? ' minus' : '');
  box.append(el('small', null, net > 0 ? pn + ' te debe' : net < 0 ? 'Le debes a ' + pn : 'Cuentas'), el('b', null, net ? money(Math.abs(net)) : 'Están a mano ✨'));
  const row = (x, ul, canDel) => {
    const li = el('li'), t = el('div', 't', x.title);
    const who = x.paid_by === ME() ? 'Pagaste tú' : 'Pagó ' + C.nameOf(x.paid_by);
    t.append(el('small', null, who + ' · ' + (x.split === 'mitad' ? 'mitad y mitad' : 'lo debe el otro') + ' · ' + C.parseDay(x.spent_on).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })));
    li.append(t, el('b', 'amt', money(+x.amount)));
    if (canDel) {
      const del = el('button'); del.type = 'button'; del.innerHTML = C.X_ICON; del.setAttribute('aria-label', 'Borrar ' + x.title);
      del.onclick = async () => { if (!confirm('¿Borrar "' + x.title + '"?')) return; const { error } = await sb.from('expenses').delete().eq('id', x.id); if (error) fail(error); else C.refreshSoon(); };
      li.append(del);
    }
    ul.append(li);
  };
  open.forEach(x => row(x, list, true));
  if (!open.length) list.append(el('li', 'none', 'Nada pendiente.'));
  $('settleBtn').hidden = !open.length;
  const closed = S.expenses.filter(x => x.settled).slice(0, 30);
  closed.forEach(x => row(x, old, false));
  $('moneyOldBox').hidden = !closed.length;
}
function radio(id) {
  const box = $(id);
  box.querySelectorAll('button').forEach(b => b.onclick = () => box.querySelectorAll('button').forEach(x => { x.setAttribute('aria-checked', x === b); x.setAttribute('aria-selected', x === b); }));
  return () => box.querySelector('[aria-checked=true]').dataset.v;
}
function bindMoney() {
  const paid = radio('mPaid'), split = radio('mSplit');
  $('moneyForm').onsubmit = async e => {
    e.preventDefault();
    if (S.expenses === null) { needs4(); return; }
    const amount = parseMoney($('mAmount').value);
    if (!(amount > 0) || amount >= 1e6) { C.toast(MONEY_HELP); return; }
    const p = C.partner();
    if (paid() === 'them' && !p) { C.toast('Primero conecta a tu pareja'); return; }
    const title = $('mTitle').value.trim();
    const row = { couple_id: S.me.couple_id, user_id: ME(), paid_by: paid() === 'me' ? ME() : p.user_id, title, amount, split: split(), spent_on: pickDay($('mDate').value) };
    const { error } = await C.busy($('moneyForm').querySelector('button[type=submit]'), () => sb.from('expenses').insert(row));
    if (error) { fail(error); return; }
    $('mTitle').value = ''; $('mAmount').value = ''; $('mDate').value = ''; C.toast('Gasto agregado'); C.refreshSoon();
    C.notify('Agregó algo en Cuentas', 'cuentas');
  };
  $('settleBtn').onclick = async () => {
    if (!confirm('¿Marcar todo como saldado?')) return;
    const { error } = await sb.from('expenses').update({ settled: true }).eq('couple_id', S.me.couple_id).eq('settled', false);
    if (error) fail(error); else { C.toast('¡A mano! 🤝'); C.refreshSoon(); C.notify('Marcó las cuentas como saldadas 🤝', 'cuentas'); }
  };
}

// ---------- guardar foto ----------
function bindSave() {
  $('viewSave').onclick = () => C.busy($('viewSave'), async () => {
    const src = $('viewImg').src; if (!src) return;
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], 'nosotros-' + Date.now() + '.jpg', { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
      const a = el('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      C.toast('Foto descargada');
    } catch (e) { if (e && e.name !== 'AbortError') C.toast('No se pudo guardar la foto'); }
  });
}

// ---------- respaldo ----------
function bindBackup() {
  $('backupBtn').onclick = () => {
    const names = Object.fromEntries(S.members.map(m => [m.user_id, m.name]));
    const who = id => names[id] || 'Alguien';
    const data = {
      app: 'Nosotros', creado: new Date().toISOString(),
      pareja: { nombres: S.members.map(m => m.name), juntos_desde: S.couple && S.couple.start_date },
      frases: S.phrases.map(p => ({ de: who(p.user_id), texto: p.text })),
      fechas: S.events.map(e => ({ nombre: e.name, fecha: e.date, cada_ano: e.yearly })),
      momentos: S.moments.map(m => ({ titulo: m.title, fecha: m.date, nota: m.note })),
      // Lo de Privado no va en el respaldo (queda en un archivo sin PIN).
      cartas: S.letters.filter(l => l.kind !== 'privada').map(l => ({ de: who(l.user_id), para: who(l.to_user), tipo: l.kind, titulo: l.title, cuando: l.when_text, abre: l.open_at, texto: l.body, escrita: l.created_at })),
      preguntas: S.answers.map(a => ({ dia: a.qday, de: who(a.user_id), respuesta: a.answer })),
      planes: S.plans.map(p => ({ tipo: p.kind, titulo: p.title, hecho: p.done_on })),
      deseos: S.wishes.map(w => ({ de: who(w.user_id), titulo: w.title, link: w.link, nota: w.note })),
      me_gusta: S.likes.map(l => ({ de: who(l.user_id), texto: l.text })),
      cuentas: (S.expenses || []).map(x => ({ concepto: x.title, monto: +x.amount, pago: who(x.paid_by), division: x.split, fecha: x.spent_on, saldado: x.settled })),
      fotos: S.photos.filter(p => !p.private).length,
      nota: 'Por privacidad, el respaldo no incluye Privado ni las fotos (solo cuántas hay).'
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = el('a'); a.href = URL.createObjectURL(blob); a.download = 'nosotros-respaldo-' + today() + '.json';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    C.toast('Respaldo descargado');
  };
}
