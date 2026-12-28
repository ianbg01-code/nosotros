// Funciones útiles: próxima vez que se ven, lista compartida, cuentas, guardar fotos y respaldo.
import { TIME_ZONE } from './config.js';
import { parseMoney, MONEY_HELP, FEATURES, isMissing, later, isPending } from './cuidado2.js';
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
  if (r.error) { S.expenses = null; if (!isMissing(r.error)) throw r.error; return; }
  S.expenses = r.data || [];
}
export function render() { renderMeet(); renderShop(); renderMoney(); }
const needs4 = () => { C.toast('Esta parte aún se está preparando'); };
// Aviso de "se está preparando" solo si de verdad falta algo en la base.
const needs = e => isMissing(e) ? needs4() : fail(e);

// ---------- próxima vez que se ven ----------
function renderMeet() {
  const card = $('meetCard'), at = S.couple && S.couple.meet_at ? new Date(S.couple.meet_at) : null;
  const left = at ? at - Date.now() : 0;
  card.hidden = !at || left < -12 * 3600e3;
  $('meetBig').hidden = card.hidden;
  const row = $('meetRowTxt');
  if (card.hidden) { if (row) row.textContent = 'Pon la fecha y aparece la cuenta regresiva'; return; }
  const m = Math.max(0, Math.ceil(left / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  $('meetKicker').textContent = left > 0 ? 'Nos vemos en' : 'Hoy nos vemos';
  $('meetCount').textContent = left <= 0 ? '¡Ya es hora!' : d ? d + ' d ' + h + ' h' : h ? h + ' h ' + mm + ' min' : mm + ' min';
  const when = at.toLocaleString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  $('meetNote').textContent = (S.couple.meet_note ? S.couple.meet_note + ' · ' : '') + when;
  if (row) { const n = document.createElement('b'), sep = document.createElement('span'); n.textContent = $('meetCount').textContent; sep.className = 'sep'; sep.textContent = ' · '; row.replaceChildren(n, sep, when); }
  $('meetBigN').textContent = $('meetCount').textContent; $('meetBigW').textContent = $('meetNote').textContent;
  card.setAttribute('aria-label', 'Próxima vez que se ven: ' + $('meetCount').textContent + ', ' + when + '. Cambiar');
}
const toLocalInput = d => { const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); };
function bindMeet() {
  $('meetCard').onclick = () => C.openSheet('meet');
  new MutationObserver(() => {
    // Solo al abrir (openSheet pone 'fresh'): al quitarse la clase 800 ms después se pisaba lo que ya estabas escribiendo.
    if (!$('p-events').classList.contains('on') || !$('p-events').classList.contains('fresh')) return;
    const at = S.couple && S.couple.meet_at;
    $('meetAt').value = at ? toLocalInput(new Date(at)) : '';
    $('meetNoteIn').value = S.couple && S.couple.meet_note || '';
    $('meetClear').hidden = !at;
    const hay = !$('meetBig').hidden; $('meetEdit').open = !hay; $('meetEdit').querySelector('summary').hidden = !hay;
    $('meetAt').min = toLocalInput(new Date());
  }).observe($('p-events'), { attributes: true });
  const save = async (meet_at, meet_note) => {
    const { error } = await sb.from('couples').update({ meet_at, meet_note }).eq('id', S.me.couple_id);
    if (error) { needs(error); return false; }
    S.couple.meet_at = meet_at; S.couple.meet_note = meet_note; renderMeet(); C.refreshSoon(); return true;
  };
  $('meetForm').onsubmit = async e => {
    e.preventDefault();
    const d = new Date($('meetAt').value);
    if (isNaN(d) || d < Date.now()) { C.toast('Elige un día y hora que todavía no pasen'); return; }
    if (!await C.busy($('meetForm').querySelector('button'), () => save(d.toISOString(), $('meetNoteIn').value.trim() || null))) return;
    C.closeSheet(); C.toast('Cuenta regresiva lista', 'i-heart');
    C.notify('Puso la fecha para verse 💞', 'nos-vemos');
  };
  $('meetClear').onclick = async () => { if (!confirm('¿Quitar la fecha para verse? Se quita para los dos.')) return; if (await save(null, null)) { C.closeSheet(); C.toast('Fecha quitada', 'i-check'); } };
}

// ---------- lista compartida ----------
function renderShop() {
  const ul = $('shopList'); ul.replaceChildren();
  const items = S.plans.filter(p => p.kind === 'compra' && !isPending('item-' + p.id));
  const todo = items.filter(p => !p.done_on), done = items.filter(p => p.done_on);
  for (const p of [...todo, ...done]) {
    const li = el('li', p.done_on ? 'done' : ''), ck = el('button', 'ck');
    ck.type = 'button'; ck.innerHTML = '<svg aria-hidden="true"><use href="#i-check"/></svg>';
    ck.setAttribute('aria-pressed', !!p.done_on); ck.setAttribute('aria-label', (p.done_on ? 'Comprado: ' : 'Marcar: ') + p.title);
    ck.onclick = async () => {
      // Doble toque: mientras se guarda el anterior, el segundo no manda otro cambio con datos viejos.
      if (ck.getAttribute('aria-busy') === 'true') return;
      ck.setAttribute('aria-pressed', !p.done_on);
      const { error } = await C.busy(ck, () => sb.from('plans').update({ done_on: p.done_on ? null : today() }).eq('id', p.id));
      if (error) { ck.setAttribute('aria-pressed', !!p.done_on); fail(error); } else C.refreshSoon();
    };
    const t = el('div', 't', p.title); t.append(el('small', null, (p.user_id === ME() ? 'Lo agregaste tú' : 'Lo agregó ' + C.nameOf(p.user_id))));
    const x = el('button'); x.type = 'button'; x.innerHTML = C.X_ICON; x.setAttribute('aria-label', 'Borrar ' + p.title);
    x.onclick = () => later('item-' + p.id, 'Artículo borrado', async () => { const { error } = await sb.from('plans').delete().eq('id', p.id); if (error) fail(error); }, renderShop);
    li.append(ck, t, x); ul.append(li);
  }
  if (!items.length) ul.append(el('li', 'none', 'Súper, farmacia, pendientes de la casa… lo ven los dos al momento.'));
  $('shopClear').hidden = !done.length;
}
function bindShop() {
  $('shopForm').onsubmit = async e => {
    e.preventDefault();
    const title = $('shopText').value.trim(); if (!title) return;
    if (S.plans.some(p => p.kind === 'compra' && !p.done_on && p.title.trim().toLowerCase() === title.toLowerCase())) { C.toast('Eso ya está en la lista'); return; }
    const { error } = await C.busy($('shopForm').querySelector('button'), () => sb.from('plans').insert({ couple_id: S.me.couple_id, user_id: ME(), title, kind: 'compra' }));
    if (error) { needs(error); return; }
    $('shopText').value = ''; delete $('shopText').dataset.typed; $('shopText').focus(); C.refreshSoon();
  };
  $('shopClear').onclick = async () => {
    const n = S.plans.filter(p => p.kind === 'compra' && p.done_on).length;
    if (!confirm('¿Quitar ' + C.plural(n, 'artículo comprado', 'artículos comprados') + '?')) return;
    const { error } = await sb.from('plans').delete().eq('couple_id', S.me.couple_id).eq('kind', 'compra').not('done_on', 'is', null);
    if (error) fail(error); else { C.toast('Lista limpia', 'i-sparkle'); C.refreshSoon(); }
  };
}

// ---------- cuentas ----------
// En centavos y con signo: los dos teléfonos redondean igual (antes podían diferir 1 centavo).
function owed(x) { const part = Math.round(x.amount * 100 / (x.split === 'mitad' ? 2 : 1)); return x.paid_by === ME() ? part : -part; }
const saldoDe = rows => { const n = rows.reduce((a, x) => a + owed(x), 0); return Math.sign(n) * Math.round(Math.abs(n)) / 100; };
function renderMoney() {
  const box = $('balance'), list = $('moneyList'), old = $('moneyOld'); box.replaceChildren(); list.replaceChildren(); old.replaceChildren();
  if (S.expenses === null) { box.className = 'balance'; box.append(el('p', 'hint notice', 'Esta parte aún se está preparando. Vuelve en un ratito.')); $('settleBtn').hidden = true; $('moneyOldBox').hidden = true; return; }
  const p = C.partner(), pn = p ? p.name : 'tu pareja';
  $('mPaidThem').textContent = p ? p.name : 'Mi pareja';
  const open = S.expenses.filter(x => !x.settled), net = saldoDe(open);
  box.className = 'balance' + (net > 0 ? ' plus' : net < 0 ? ' minus' : '');
  box.append(el('small', null, net > 0 ? pn + ' te debe' : net < 0 ? 'Le debes a ' + pn : 'Cuentas'), el('b', null, net ? money(Math.abs(net)) : 'Están a mano'));
  const row = (x, ul, canDel) => {
    const li = el('li'), t = el('div', 't', x.title);
    const who = x.paid_by === ME() ? 'Pagaste tú' : 'Pagó ' + C.nameOf(x.paid_by);
    t.append(el('small', null, who + ' · ' + (x.split === 'mitad' ? 'mitad y mitad' : x.paid_by === ME() ? 'lo debe ' + pn : 'lo debes tú') + ' · ' + C.parseDay(x.spent_on).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })));
    li.append(t, el('b', 'amt', money(+x.amount)));
    if (canDel) {
      const del = el('button'); del.type = 'button'; del.innerHTML = C.X_ICON; del.setAttribute('aria-label', 'Borrar ' + x.title);
      del.onclick = async () => { if (!confirm('¿Borrar "' + x.title + '"?')) return; const { error } = await sb.from('expenses').delete().eq('id', x.id); if (error) fail(error); else C.refreshSoon(); };
      li.append(del);
    }
    if (x.settled) {
      const re = el('button', 'undoLink', 'Reabrir'); re.type = 'button'; re.setAttribute('aria-label', 'Reabrir ' + x.title);
      re.onclick = () => C.busy(re, async () => { const { error } = await sb.from('expenses').update({ settled: false }).eq('id', x.id); if (error) fail(error); else C.refreshSoon(); });
      li.append(re);
    }
    ul.append(li);
  };
  open.forEach(x => row(x, list, true));
  if (!open.length) list.append(el('li', 'none', 'Nada pendiente.'));
  $('settleBtn').hidden = !open.length;
  const allClosed = S.expenses.filter(x => x.settled), closed = allClosed.slice(0, 30);
  closed.forEach(x => row(x, old, false));
  $('moneyOldBox').hidden = !closed.length;
  $('moneyOldBox').querySelector('summary').textContent = 'Ya saldados (' + allClosed.length + ')';
}
function radio(id) {
  const box = $(id);
  box.querySelectorAll('button').forEach(b => b.onclick = () => box.querySelectorAll('button').forEach(x => { x.setAttribute('aria-checked', x === b); x.setAttribute('aria-selected', x === b); }));
  return () => box.querySelector('[aria-checked=true]').dataset.v;
}
function bindMoney() {
  const paid = radio('mPaid'), split = radio('mSplit');
  // Se actualiza al tocarlo: si la app quedó abierta desde ayer, el límite no se queda en el día anterior.
  $('mDate').max = today(); $('mDate').onfocus = () => { $('mDate').max = today(); };
  $('moneyForm').onsubmit = async e => {
    e.preventDefault();
    if (S.expenses === null) { needs4(); return; }
    const amount = parseMoney($('mAmount').value);
    if (!(amount > 0) || amount >= 1e6) { C.toast(MONEY_HELP); return; }
    const p = C.partner();
    if (paid() === 'them' && !p) { C.toast('Primero conecta a tu pareja'); return; }
    const title = $('mTitle').value.trim();
    if (!title) { C.toast('Escribe en qué fue el gasto'); return; }
    const row = { couple_id: S.me.couple_id, user_id: ME(), paid_by: paid() === 'me' ? ME() : p.user_id, title, amount, split: split(), spent_on: pickDay($('mDate').value) };
    const { error } = await C.busy($('moneyForm').querySelector('button[type=submit]'), () => sb.from('expenses').insert(row));
    if (error) { needs(error); return; }
    $('mTitle').value = ''; $('mAmount').value = ''; $('mDate').value = ''; for (const i of ['mTitle', 'mAmount', 'mDate']) delete $(i).dataset.typed; C.toast('Gasto agregado', 'i-check'); C.refreshSoon();
    C.notify('Agregó algo en Cuentas', 'cuentas');
  };
  $('settleBtn').onclick = async () => {
    // Solo se saldan los gastos que están en pantalla, no uno que acaba de anotar tu pareja.
    const open = (S.expenses || []).filter(x => !x.settled), net = saldoDe(open);
    if (!open.length) return;
    if (!confirm('¿Marcar ' + C.plural(open.length, 'gasto', 'gastos') + ' como saldado' + (open.length === 1 ? '' : 's') + (net ? ' (' + money(Math.abs(net)) + ' de diferencia)' : '') + '?')) return;
    const { error } = await sb.from('expenses').update({ settled: true }).in('id', open.map(x => x.id));
    if (error) fail(error); else { C.toast('¡A mano!', 'i-check'); C.refreshSoon(); C.notify('Marcó las cuentas como saldadas 🤝', 'cuentas'); }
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
// Lo de las demás funciones, con lo que ya está cargado. Si una parte falta en la base, se omite.
function extras(who) {
  const s = id => (FEATURES.find(f => f.id === id) || {}).s, out = {};
  const add = (key, data, fn) => { if (data) out[key] = data.map(fn); };
  add('gratitud', s('frasco'), r => ({ de: who(r.user_id), dia: r.day, texto: r.text }));
  add('vales', s('vales'), r => ({ de: who(r.user_id), para: who(r.to_user), texto: r.text, estado: r.status }));
  add('paseos', s('paseos'), r => ({ anoto: who(r.user_id), dia: r.day, lugar: r.place, estrellas: r.stars, nota: r.note }));
  add('consuelo', s('consuelo'), r => ({ de: who(r.user_id), texto: r.text }));
  add('canciones', s('cancion'), r => ({ de: who(r.user_id), semana: r.week, titulo: r.title, artista: r.artist, enlace: r.url, nota: r.note }));
  add('lugares', s('lugares'), r => ({ nombre: r.name, tipo: r.kind, nota: r.note, fuimos: r.done_on }));
  const rec = s('recetas');
  if (rec) add('recetas', rec.recipes, r => ({ nombre: r.title, pasos: r.notes, cocinada: rec.cooks.filter(c => c.recipe_id === r.id).map(c => c.day) }));
  const tr = s('tradiciones');
  if (tr) add('tradiciones', tr.t, r => ({ nombre: r.title, dia: r.day, mes: r.month, nota: r.note, hecha: tr.d.filter(d => d.tradition_id === r.id).map(d => d.year) }));
  const rut = s('rutina');
  if (rut) add('rutina', rut.items, r => ({ de: who(r.user_id), paso: r.label, momento: r.slot }));
  const q = s('quiz');
  if (q) add('quiz', q.q, r => ({ de: who(r.user_id), pregunta: r.question, respuesta: (q.a.find(a => a.quiz_id === r.id) || {}).answer }));
  const ah = s('ahorro');
  if (ah) add('metas', ah.g, r => ({ titulo: r.title, meta: +r.target, aportes: ah.a.filter(a => a.goal_id === r.id).map(a => ({ de: who(a.user_id), monto: +a.amount })) }));
  if (S.cuidado) {
    add('manuales', S.cuidado.manuals, r => ({ de: who(r.user_id), calma: r.calma, molesta: r.molesta, consuelo: r.consuelo, comida: r.comida }));
    add('check_in_de_la_semana', S.cuidado.checkins, r => ({ de: who(r.user_id), semana: r.semana, necesito: r.necesito, agradezco: r.agradezco }));
  }
  return out;
}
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
      ...extras(who),
      fotos: S.photos.filter(p => !p.private).length,
      nota: 'Por privacidad, el respaldo no incluye Privado, el ciclo ni las fotos (solo cuántas hay). Los mensajes de voz no se incluyen.'
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = el('a'); a.href = URL.createObjectURL(blob); a.download = 'nosotros-respaldo-' + today() + '.json';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    C.toast('Respaldo descargado', 'i-check');
  };
}
