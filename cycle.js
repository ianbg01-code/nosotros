// Calendario del ciclo: sección principal. Ella registra; la app estima con su historial
// (y, si quiere, con temperatura/LH/moco). Su pareja solo lo ve si ella activa "Compartir".
import { TIME_ZONE } from './config.js';
import { predict, precise, addDays, between } from './cycle-calc.js';
import { CONTENT, HELP_TIPS, SYM_TIPS, SIGNALS, PRECISE_TEXT } from './cycle-content.js';

export const TABLES = ['cycle_days', 'cycle_settings', 'cycle_logs', 'cycle_predictions'];
let C, sb, S, $, el;
const ME = () => S.user.id;
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const dayIn = tz => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date()); } catch { return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date()); } };
const D = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const nice = s => D(s).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
const niceW = s => D(s).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
const range = (a, b) => a.slice(0, 7) === b.slice(0, 7) ? D(a).getDate() + '–' + nice(b) : nice(a) + ' – ' + nice(b);
const fail = e => C.toast(C.errText(e));
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

const PHASES = {
  menstrual: { name: 'Menstruación', color: '#ff7a9c' },
  folicular: { name: 'Fase folicular', color: '#8fb8ff' },
  fertil: { name: 'Días fértiles', color: '#7fe0b8' },
  lutea: { name: 'Fase lútea', color: '#c7a6ff' },
  premenstrual: { name: 'Antes del periodo', color: '#ffb37a' },
  tarde: { name: 'Retraso', color: '#ffd36b' },
  sin_datos: { name: 'Sin estimación', color: '#b9b4cc' },
};
const FLOW = ['Manchado', 'Ligero', 'Medio', 'Abundante'], PAIN = ['Leve', 'Medio', 'Fuerte'];
const MOODS = { tranquila: 'Tranquila', feliz: 'Feliz', con_energia: 'Con energía', sensible: 'Sensible', irritable: 'Irritable', triste: 'Triste', ansiosa: 'Ansiosa', cansada: 'Cansada' };
const SYMS = { cabeza: 'Dolor de cabeza', espalda: 'Dolor de espalda', hinchazon: 'Hinchazón', senos: 'Senos sensibles', nauseas: 'Náuseas', antojos: 'Antojos', acne: 'Acné', sueno_malo: 'Dormí mal', digestion: 'Digestión' };
const HELP = { abrazo: 'Un abrazo', platicar: 'Platicar', espacio: 'Espacio', distraccion: 'Distraerme', antojo: 'Un antojo', descanso: 'Descansar' };

// Estado de la vista que sobrevive a cada render.
const ui = { month: null, sel: null, open: new Set(), rot: 0, imp: null, saved: '' };

export function setup(ctx) { C = ctx; ({ sb, S, $, el } = ctx); $('cycleCard').onclick = () => C.showView('cycle'); }

export async function load() {
  const cid = S.me.couple_id;
  const [d, st] = await Promise.all([
    sb.from('cycle_days').select('*').eq('couple_id', cid).order('start_date', { ascending: false }).limit(200),
    sb.from('cycle_settings').select('*').eq('couple_id', cid),
  ]);
  if (d.error || st.error) { S.cycle = null; return; }
  const cy = { days: d.data || [], settings: st.data || [], logs: [], preds: [], ptoday: null, v7: false };
  const [lg, pr] = await Promise.all([
    sb.from('cycle_logs').select('*').eq('user_id', ME()).order('day', { ascending: false }).limit(400),
    sb.from('cycle_predictions').select('*').eq('couple_id', cid).order('cycle_start', { ascending: false }).limit(60),
  ]);
  if (!lg.error && !pr.error) {
    cy.v7 = true; cy.logs = lg.data || []; cy.preds = pr.data || [];
    const p = C.partner();
    if (p && cy.settings.some(x => x.user_id === p.user_id && x.share)) {
      const r = await sb.rpc('partner_cycle_today');
      if (!r.error && Array.isArray(r.data) && r.data.length) cy.ptoday = [...r.data].sort((a, b) => a.day < b.day ? 1 : -1)[0];
    }
  }
  S.cycle = cy;
}

// ---------- modelo ----------
function ownerId() {
  if (!S.cycle) return null;
  if (S.cycle.days.some(x => x.user_id === ME()) || S.cycle.settings.some(x => x.user_id === ME())) return ME();
  const p = C.partner();
  return p && S.cycle.settings.some(x => x.user_id === p.user_id && x.share) ? p.user_id : null;
}
const canLog = owner => owner === ME() || (owner && settingsOf(owner).share && settingsOf(owner).partner_log === true);
const settingsOf = id => S.cycle.settings.find(x => x.user_id === id) || { share: false, remind: true, mode: 'normal' };
function model(owner) {
  const days = S.cycle.days.filter(x => x.user_id === owner).sort((a, b) => a.start_date < b.start_date ? -1 : 1);
  const st = settingsOf(owner), today = dayIn(st.tz || TIME_ZONE), mode = st.mode || 'normal';
  if (!days.length) return null;
  let m;
  if (owner === ME()) m = precise(days, st.precise ? S.cycle.logs : [], today, mode, S.cycle.preds.filter(p => p.user_id === owner));
  else {
    m = predict(days, today, mode);
    const sig = m && m.predictable && mode === 'normal' && S.cycle.preds.find(p => p.user_id === owner && p.cycle_start === m.last.start_date && p.method !== 'cal');
    if (sig) {
      const next = sig.next_date, ovu = sig.ovu || addDays(next, -13);
      const phase = today > sig.hi ? 'tarde' : m.phase === 'menstrual' ? 'menstrual' : between(today, next) <= 5 ? 'premenstrual' : today > ovu ? 'lutea' : today >= addDays(ovu, -5) ? 'fertil' : 'folicular';
      m = { ...m, method: sig.method, next, nextLo: sig.lo, nextHi: sig.hi, r: between(next, sig.hi), ovu, fertA: addDays(ovu, -5), fertB: ovu, phase, late: Math.max(0, between(next, today)) };
    }
  }
  return m && { ...m, days, today, mode, st };
}
const logOf = d => S.cycle.logs.find(x => x.day === d);

// Guarda la predicción del ciclo actual: 'cal' queda congelada (mide aciertos); la de señales se actualiza.
async function savePreds(m) {
  if (!S.cycle.v7 || !m.predictable || m.mode !== 'normal') return;
  const cal = predict(m.days, m.today, m.mode), start = m.last.start_date;
  const key = start + m.method + m.next + m.r;
  if (ui.saved === key) return; ui.saved = key;
  const base = { user_id: ME(), couple_id: S.me.couple_id, cycle_start: start };
  if (cal && cal.predictable && !S.cycle.preds.some(p => p.user_id === ME() && p.cycle_start === start && p.method === 'cal'))
    await sb.from('cycle_predictions').upsert({ ...base, method: 'cal', next_date: cal.next, lo: cal.nextLo, hi: cal.nextHi, ovu: cal.ovu }, { onConflict: 'user_id,cycle_start,method', ignoreDuplicates: true });
  const stale = ['temp', 'lh', 'moco'].filter(x => x !== m.method);
  await sb.from('cycle_predictions').delete().eq('user_id', ME()).eq('cycle_start', start).in('method', stale);
  if (m.method !== 'cal') await sb.from('cycle_predictions').upsert({ ...base, method: m.method, next_date: m.next, lo: m.nextLo, hi: m.nextHi, ovu: m.ovu }, { onConflict: 'user_id,cycle_start,method' });
}

// ---------- tarjeta de inicio y render ----------
const pick = (arr, n, off = 0) => { if (!arr || !arr.length) return []; const k = Math.floor(Date.now() / 864e5) + off; return Array.from({ length: Math.min(n, arr.length) }, (_, i) => arr[(k + i) % arr.length]); };
function nextText(m, mine) {
  if (!m.predictable) return m.reason === 'paused' ? 'Estimación en pausa' : 'Sin estimación por ahora';
  if (m.phase === 'tarde') return (mine ? 'Tu periodo' : 'Su periodo') + ' se esperaba ' + range(m.nextLo, m.nextHi);
  if (m.phase === 'menstrual') return 'Día ' + m.day + ' del periodo';
  const left = between(m.today, m.next);
  return (mine ? 'Periodo' : 'Su periodo') + (left > 0 ? ' en ' + C.plural(left, 'día', 'días') + ' · ' : ' entre ') + range(m.nextLo, m.nextHi);
}
export function render() {
  const card = $('cycleCard'), owner = ownerId(), m = owner && model(owner);
  card.hidden = !m;
  const tab = document.querySelector('#tabbar [data-view="cycle"]');
  const row = document.querySelector('#v-more [data-go="cycle"]'); if (row) row.hidden = true; // ya es pestaña principal
  if (tab && tab.hidden) { tab.hidden = false; C.placePill && C.placePill(); }
  if (m) {
    const ph = PHASES[m.phase] || PHASES.sin_datos, mine = owner === ME();
    card.style.setProperty('--ph', ph.color);
    $('cycleKicker').textContent = (mine ? 'Tu ciclo' : 'Ciclo de ' + C.nameOf(owner)) + ' · día ' + m.day;
    $('cyclePhase').textContent = ph.name;
    $('cycleTip').textContent = nextText(m, mine);
  }
  if ($('v-cycle').hidden) return;
  const a = document.activeElement;
  if (a && $('cycleBody').contains(a) && /INPUT|TEXTAREA/.test(a.tagName) && a.type !== 'checkbox') return; // no interrumpir mientras escribe
  view();
}
export function opened() { view(); }

// ---------- vista ----------
function details(key, title, fill) {
  const d = el('details', 'secBox'); d.dataset.k = key; d.open = ui.open.has(key);
  d.append(el('summary', null, title));
  d.ontoggle = () => { d.open ? ui.open.add(key) : ui.open.delete(key); if (d.open && !d.dataset.f) { d.dataset.f = 1; fill(d); } };
  if (d.open) { d.dataset.f = 1; fill(d); }
  return d;
}
function view() {
  const box = $('cycleBody'); box.replaceChildren();
  if (!S.cycle) { box.append(el('p', 'hint notice', 'Esta parte aún se está preparando. Vuelve en un ratito.')); return; }
  const owner = ownerId();
  if (!owner) { box.append(calendar(blank(), false)); intro(box); return; }
  const mine = owner === ME(), m = model(owner);
  if (!S.cycle.v7 && mine) box.append(el('p', 'hint notice', 'El registro diario, el modo preciso y los aciertos aún se están preparando (schema9.sql).'));
  if (!m) {
    if (!ui.month) ui.month = dayIn(TZ).slice(0, 7);
    box.append(calendar(blank(), false), el('p', 'q', 'Registra el primer día de tu último periodo para empezar.'));
    const b = el('button', 'primary', 'Hoy me bajó'); b.type = 'button'; b.onclick = () => C.busy(b, () => addStart(dayIn(TZ)));
    box.append(b, otherDate(), importBox(true), settingsBox()); return;
  }
  if (!ui.month) ui.month = m.today.slice(0, 7);
  if (ui.sel && (ui.sel > m.today || !canLog(owner))) ui.sel = null;
  if (mine) savePreds(m).catch(() => {});
  box.append(calendar(m, mine, canLog(owner)), todayCard(m, mine, owner));
  if (mine) {
    if (m.days.length < 3 && !ui.open.has('imp')) {
      const nudge = el('button', 'link', '¿Tienes fechas anteriores en otra app? Importarlas'); nudge.type = 'button';
      nudge.onclick = () => { ui.open.add('imp'); view(); $('cycleBody').querySelector('[data-k="imp"]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
      box.append(nudge);
    }
    ownerBelow(box, m);
  } else partnerBelow(box, m);
  box.append(el('p', 'hint warn', 'Fechas estimadas con su historial. No es un método anticonceptivo ni sustituye a una médica.'));
}

const blank = () => { const t = dayIn(TZ); if (!ui.month) ui.month = t.slice(0, 7); return { days: [], today: t, predictable: false }; };
function intro(box) {
  const p = C.partner(), name = p ? p.name : 'Tu pareja', card = el('section', 'glass ck-intro');
  card.append(el('p', 'ck-k', 'Calendario del ciclo'));
  card.append(el('p', 'q', 'Aquí aparecerá el ciclo de ' + name + ' cuando lo comparta contigo'));
  const ul = el('ul', 'ck-pts');
  for (const t of ['En qué fase va y cuándo viene su próximo periodo', 'Cómo se siente y qué le ayudaría hoy', 'Ideas para acompañarla y un mensaje listo para mandar']) ul.append(el('li', null, t));
  card.append(ul, el('p', 'hint', 'Ella lo registra desde su teléfono y decide si lo comparte. No tienes que hacer nada.'));
  box.append(card);
  box = el('section', 'ck-intro2'); $('cycleBody').append(box);
  box.append(el('p', 'hint', '¿Eres tú quien tiene el periodo?'));
  const b = el('button', 'primary ghost', 'Sí, registrar mi ciclo'); b.type = 'button';
  b.onclick = () => C.busy(b, async () => {
    const { error } = await sb.from('cycle_settings').upsert({ user_id: ME(), couple_id: S.me.couple_id, share: false, remind: true, tz: TZ });
    if (error) { fail(error); return; }
    await load(); render(); view();
  });
  box.append(b, el('p', 'hint', 'Solo tú puedes registrarlo. ' + name + ' lo ve únicamente si activas "Compartir", y lo puedes apagar o borrar cuando quieras.'));
}

// ---------- calendario mensual ----------
function dayInfo(m, mine) {
  const per = new Set(), est = new Set(), rng = new Set(), fert = new Set(), ovu = new Set();
  m.days.forEach((x, i) => {
    const last = i === m.days.length - 1;
    const end = x.end_date || (last ? (m.bleeding ? m.today : addDays(x.start_date, m.plen - 1)) : addDays(x.start_date, m.plen - 1));
    for (let d = x.start_date; d <= end && d <= m.today; d = addDays(d, 1)) per.add(d);
  });
  if (m.predictable) {
    for (let k = 0; k < 3; k++) {
      const len = m.len || between(m.last.start_date, m.next), c = addDays(m.next, k * len), r = Math.min(9, m.r + k);
      for (let i = -r; i <= r; i++) { const d = addDays(c, i); if (d > m.today) rng.add(d); }
      for (let i = 0; i < m.plen; i++) { const d = addDays(c, i); if (d > m.today) est.add(d); }
      if (m.ovu) { const o = addDays(m.ovu, k * len); ovu.add(o); for (let i = -5; i <= 0; i++) fert.add(addDays(o, i)); }
    }
  }
  const logs = new Set(mine ? S.cycle.logs.map(x => x.day) : []);
  return { per, est, rng, fert, ovu, logs };
}
function calendar(m, mine, log = mine) {
  const info = dayInfo(m, mine), wrap = el('section', 'glass ck-cal');
  const [y, mo] = ui.month.split('-').map(Number);
  const first = (m.days[0] ? m.days[0].start_date : m.today).slice(0, 7), lastM = addDays(m.today, 100).slice(0, 7);
  const head = el('div', 'ck-head'), title = el('b', null, (t => t[0].toUpperCase() + t.slice(1))(new Date(y, mo - 1, 1).toLocaleDateString('es-MX', { month: 'long' })) + ' ' + y);
  const nav = (txt, delta, lbl) => {
    const b = el('button', 'ck-nav', txt); b.type = 'button'; b.setAttribute('aria-label', lbl);
    const t = new Date(y, mo - 1 + delta, 1), key = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
    b.disabled = key < first || key > lastM;
    b.onclick = () => { ui.month = key; view(); };
    return b;
  };
  head.append(nav('‹', -1, 'Mes anterior'), title, nav('›', 1, 'Mes siguiente'));
  const grid = el('div', 'ck-grid'); grid.setAttribute('role', 'grid');
  for (const w of ['L', 'M', 'M', 'J', 'V', 'S', 'D']) grid.append(el('span', 'ck-wd', w));
  const off = (new Date(y, mo - 1, 1).getDay() + 6) % 7, n = new Date(y, mo, 0).getDate();
  for (let i = 0; i < off; i++) grid.append(el('span'));
  for (let dd = 1; dd <= n; dd++) {
    const d = ui.month + '-' + String(dd).padStart(2, '0'), b = el('button', 'ck-d', String(dd)); b.type = 'button';
    const tags = [];
    if (info.per.has(d)) { b.classList.add('per'); tags.push('periodo'); }
    else if (info.est.has(d)) { b.classList.add('est'); tags.push('periodo estimado'); }
    else if (info.rng.has(d)) b.classList.add('rng');
    if (!info.per.has(d) && info.fert.has(d)) { b.classList.add('fert'); tags.push('fértil'); }
    if (info.ovu.has(d)) { b.classList.add('ovu'); tags.push('ovulación estimada'); }
    if (info.logs.has(d)) { b.classList.add('lg'); tags.push('con registro'); }
    if (d === m.today) { b.classList.add('now'); tags.push('hoy'); }
    if (d === (ui.sel || m.today) && log) b.setAttribute('aria-pressed', 'true');
    b.setAttribute('aria-label', dd + ' de ' + D(d).toLocaleDateString('es-MX', { month: 'long' }) + (tags.length ? ', ' + tags.join(', ') : ''));
    if (!log || d > m.today) b.disabled = true;
    else b.onclick = () => { ui.sel = d === m.today ? null : d; view(); };
    grid.append(b);
  }
  const lg = el('div', 'ck-legend');
  [['per', 'Periodo'], ['est', 'Estimado'], ['fert', 'Fértil'], ['ovu', 'Ovulación']].forEach(([k, t]) => { const s = el('span'); s.append(el('i', k), document.createTextNode(t)); lg.append(s); });
  if (ui.month !== m.today.slice(0, 7)) { const b = el('button', 'link', 'Hoy'); b.type = 'button'; b.onclick = () => { ui.month = m.today.slice(0, 7); view(); }; lg.append(b); }
  wrap.append(head, grid, lg);
  return wrap;
}

// ---------- tarjeta única: hoy (o el día elegido) ----------
function ring(m) {
  const ph = PHASES[m.phase] || PHASES.sin_datos, L = Math.max(m.len || 28, m.day), R = 44, P = 2 * Math.PI * R;
  const frac = Math.min(1, m.day / L);
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 104 104'); svg.setAttribute('class', 'ck-ring'); svg.setAttribute('aria-hidden', 'true');
  const c = (stroke, dash, w) => { const x = document.createElementNS(NS, 'circle'); x.setAttribute('cx', 52); x.setAttribute('cy', 52); x.setAttribute('r', R); x.setAttribute('fill', 'none'); x.setAttribute('stroke', stroke); x.setAttribute('stroke-width', w); if (dash) { x.setAttribute('stroke-dasharray', dash); x.setAttribute('stroke-linecap', 'round'); x.setAttribute('transform', 'rotate(-90 52 52)'); } return x; };
  svg.append(c('rgba(255,255,255,.14)', null, 8), c(ph.color, (P * frac).toFixed(1) + ' ' + P.toFixed(1), 8));
  const box = el('div', 'ck-ringbox'); box.append(svg);
  const t = el('div', 'ck-ringtxt'); t.append(el('small', null, 'día'), el('b', null, String(m.day))); box.append(t);
  return box;
}
function chips(map, sel, onTap, read) {
  const w = el('div', 'ck-chips');
  for (const [k, label] of Object.entries(map)) {
    const on = sel.includes(k), b = el('button', 'ck-chip', label); b.type = 'button';
    b.setAttribute('aria-pressed', String(on));
    if (read) b.disabled = true; else b.onclick = () => onTap(k, !on);
    w.append(b);
  }
  return w;
}
function todayCard(m, mine, owner) {
  const ph = PHASES[m.phase] || PHASES.sin_datos, card = el('section', 'glass ck-today');
  card.style.setProperty('--ph', ph.color);
  const sel = canLog(owner) && ui.sel;
  if (sel) return pastDay(card, m, sel, owner);
  const top = el('div', 'ck-top'), txt = el('div');
  txt.append(el('small', 'ck-kick', mine ? 'Hoy' : 'Ciclo de ' + C.nameOf(m.last.user_id)), el('b', 'ck-phase', ph.name), el('p', 'ck-next', nextText(m, mine)));
  if (m.predictable && m.phase !== 'menstrual') {
    const conf = el('p', 'ck-conf', 'Confianza ' + m.confidence + (m.method && m.method !== 'cal' ? (m.confirmed ? ' · ovulación confirmada' : ' · con tus señales') : ''));
    txt.append(conf);
  }
  top.append(ring(m), txt); card.append(top);
  if (m.irregular) card.append(el('p', 'hint', 'Tus últimos ciclos han variado; las fechas pueden moverse.'));
  if (m.skipped && m.skipped.length) card.append(el('p', 'hint', 'Un ciclo muy corto o muy largo no se usó en el cálculo. Revisa el historial si fue un error.'));
  if (m.askTest && mine) card.append(el('p', 'hint warn', 'Tu temperatura sigue alta desde hace 18 días o más y el periodo no llega: hazte una prueba de embarazo.'));
  if (mine) {
    if (S.cycle.v7 && m.st.precise && m.mode === 'normal') card.append(preciseRow(m.today));
    const act = el('div', 'ck-act');
    if (m.bleeding) {
      const end = el('button', 'primary', 'Ya se me quitó'); end.type = 'button';
      end.onclick = () => C.busy(end, () => setEnd(m.last, m.today));
      act.append(end);
    } else {
      const start = el('button', 'primary', 'Hoy me bajó'); start.type = 'button';
      start.onclick = () => C.busy(start, () => addStart(m.today));
      act.append(start);
    }
    card.append(act);
    if (S.cycle.v7) card.append(logEditor(m.today, m));
  } else {
    partnerToday(card);
    // Con permiso de ella, la pareja puede anotar inicio y fin (nada más).
    if (canLog(owner)) {
      const act = el('div', 'ck-act');
      const b = m.bleeding ? el('button', 'primary ghost', 'Ya se le quitó') : el('button', 'primary ghost', 'Le bajó hoy'); b.type = 'button';
      b.onclick = () => C.busy(b, () => m.bleeding ? setEnd(m.last, m.today, owner) : addStart(m.today, owner));
      act.append(b); card.append(act, el('p', 'hint', 'También puedes tocar un día pasado en el calendario. ' + C.nameOf(owner) + ' ve quién anotó cada fecha.'));
    }
  }
  return card;
}
function pastDay(card, m, d, owner = ME()) {
  const mine = owner === ME();
  card.append(el('small', 'ck-kick', 'Día elegido'), el('b', 'ck-phase', niceW(d)));
  const rec = m.days.find(x => x.start_date === d), within = [...m.days].reverse().find(x => x.start_date < d && between(x.start_date, d) <= 14);
  const act = el('div', 'ck-act');
  if (rec) {
    card.append(el('p', 'ck-next', 'Aquí empezó un periodo.' + (rec.added_by && rec.added_by !== rec.user_id ? ' Lo anotó ' + (rec.added_by === ME() ? 'tú' : C.nameOf(rec.added_by)) + '.' : '')));
    if (mine || rec.added_by === ME()) {
      const del = el('button', 'link danger', 'Quitar este inicio'); del.type = 'button';
      del.onclick = async () => { if (!confirm('¿Quitar esta fecha?')) return; const { error } = await sb.from('cycle_days').delete().eq('id', rec.id); if (error) fail(error); else { ui.sel = null; C.refreshSoon(); } };
      act.append(del);
    }
  } else {
    const st = el('button', 'primary', 'Empezó este día'); st.type = 'button'; st.onclick = () => C.busy(st, () => addStart(d, owner));
    act.append(st);
    if (within) { const en = el('button', 'primary ghost', 'Terminó este día'); en.type = 'button'; en.onclick = () => C.busy(en, () => setEnd(within, d, owner)); act.append(en); }
  }
  const back = el('button', 'link', 'Volver a hoy'); back.type = 'button'; back.onclick = () => { ui.sel = null; view(); };
  act.append(back); card.append(act);
  if (S.cycle.v7 && mine) { if (m.st.precise) card.append(preciseRow(d)); card.append(logEditor(d, m)); }
  return card;
}

// Registro diario (cycle_logs). Guarda al tocar; la nota y la temperatura al salir del campo.
async function saveLog(d, patch) {
  const prev = logOf(d) || { moods: [], symptoms: [], help: [] };
  const row = { ...prev, ...patch, user_id: ME(), couple_id: S.me.couple_id, day: d }; delete row.updated_at;
  S.cycle.logs = [row, ...S.cycle.logs.filter(x => x.day !== d)];
  view();
  const { error } = await sb.from('cycle_logs').upsert(row, { onConflict: 'user_id,day' });
  if (error) { fail(error); await load(); view(); }
}
function preciseRow(d) {
  const lg = logOf(d) || {}, row = el('div', 'ck-precise');
  const inp = el('input'); inp.inputMode = 'decimal'; inp.placeholder = '36.50'; inp.value = lg.temp ?? ''; inp.setAttribute('aria-label', 'Temperatura basal en °C');
  inp.onchange = () => {
    const v = inp.value.trim().replace(',', '.');
    if (v === '') { saveLog(d, { temp: null }); return; }
    const t = Math.round(+v * 100) / 100;
    if (!(t >= 34 && t <= 39.99)) { C.toast('Escribe una temperatura entre 34 y 39.99 °C'); return; }
    saveLog(d, { temp: t });
    if (t >= 37.5 && !lg.temp_skip) C.toast('¿Fiebre o mala noche? Puedes marcar "No contar hoy".');
  };
  const t = el('label', 'ck-temp'); t.append(inp, el('span', null, '°C'));
  const lh = el('div', 'seg ck-lh');
  [[0, 'LH −'], [1, 'LH +']].forEach(([v, txt]) => { const b = el('button', null, txt); b.type = 'button'; b.setAttribute('aria-pressed', String(lg.lh === v)); b.onclick = () => saveLog(d, { lh: lg.lh === v ? null : v }); lh.append(b); });
  row.append(t, lh);
  return row;
}
function logEditor(d, m) {
  return details('log', '¿Cómo te sientes?', box => {
    const lg = logOf(d) || { moods: [], symptoms: [], help: [] }, p = C.partner(), pn = p ? p.name : 'tu pareja';
    const seg = (title, labels, key) => {
      box.append(el('p', 'ck-lbl', title));
      const s = el('div', 'seg');
      labels.forEach((t, i) => { const b = el('button', null, t); b.type = 'button'; b.setAttribute('aria-pressed', String(lg[key] === i + 1)); b.onclick = () => saveLog(d, { [key]: lg[key] === i + 1 ? null : i + 1 }); s.append(b); });
      box.append(s);
    };
    const multi = (title, map, key, max, hint) => {
      box.append(el('p', 'ck-lbl', title));
      box.append(chips(map, lg[key] || [], (k, on) => {
        const cur = (lg[key] || []).filter(x => x !== k);
        if (on && cur.length >= max) { C.toast('Máximo ' + max); return; }
        saveLog(d, { [key]: on ? [...cur, k] : cur });
      }));
      if (hint) box.append(el('p', 'hint', hint));
    };
    if (m.phase === 'menstrual' || m.days.some(x => x.start_date <= d && between(x.start_date, d) < 10)) seg('Flujo', FLOW, 'flow');
    seg('Dolor', PAIN, 'pain');
    multi('Ánimo', MOODS, 'moods', 6);
    multi('Síntomas', SYMS, 'symptoms', 9);
    multi('Me ayudaría', HELP, 'help', 6, m.st.share ? pn + ' verá esto para saber cómo acompañarte.' : 'Si compartes, ' + pn + ' lo verá.');
    const note = el('textarea'); note.rows = 2; note.maxLength = 500; note.placeholder = 'Nota (opcional)'; note.value = lg.note || ''; note.setAttribute('aria-label', 'Nota del día');
    note.onchange = () => saveLog(d, { note: note.value.trim() || null });
    box.append(note);
    const check = (label, key) => { const l = el('label', 'check'), i = el('input'); i.type = 'checkbox'; i.checked = !!lg[key]; i.onchange = () => saveLog(d, { [key]: i.checked }); l.append(i, document.createTextNode(label)); box.append(l); };
    if (m.st.share) check('Que ' + pn + ' vea la nota', 'share_note');
    if (m.st.precise) {
      seg('Moco', PRECISE_TEXT.mucus, 'mucus');
      check(PRECISE_TEXT.skip, 'temp_skip');
    }
    if (m.st.share) check('Solo para mí (este día no se comparte)', 'private');
  });
}
function partnerToday(card) {
  const t = S.cycle.ptoday;
  if (!t) return;
  const when = t.day === dayIn(TIME_ZONE) ? '' : ' (ayer)';
  if (t.help && t.help.length) {
    const b = el('div', 'ck-help'); b.append(el('small', null, 'Le ayudaría' + when));
    b.append(chips(Object.fromEntries(t.help.map(k => [k, HELP[k] || k])), t.help, null, true));
    card.append(b);
  }
  const read = [...(t.moods || []).map(k => MOODS[k]), ...(t.symptoms || []).map(k => SYMS[k]), t.pain ? 'Dolor ' + PAIN[t.pain - 1].toLowerCase() : null].filter(Boolean);
  if (read.length) { const w = el('div', 'ck-chips'); read.forEach(x => w.append(el('span', 'ck-chip ro', x))); card.append(w); }
  if (t.note) card.append(el('p', 'ck-note', '“' + t.note + '”'));
}

// ---------- debajo de la tarjeta ----------
function tipsBox(title, list) { const b = el('div', 'box ck-tips'); b.append(el('b', null, title)); const ul = el('ul', 'tips'); list.forEach(t => ul.append(el('li', null, t))); b.append(ul); return b; }
const content = m => CONTENT[m.predictable || m.phase === 'menstrual' ? m.phase : 'sin_datos'] || CONTENT.sin_datos;
function ownerBelow(box, m) {
  const c = content(m);
  box.append(tipsBox('Para ti hoy', pick(c.her, 2)));
  box.append(details('why', '¿Por qué me siento así?', d => { const ul = el('ul', 'tips'); c.why.forEach(t => ul.append(el('li', null, t))); d.append(ul); }));
  if (S.cycle.v7 && m.st.precise) box.append(details('chart', 'Mi temperatura', d => d.append(tempChart(m))));
  box.append(details('acc', 'Mis aciertos', d => accuracy(d, m)));
  box.append(details('hist', 'Historial (' + m.days.length + ')', d => history(d, m)));
  box.append(details('doc', 'Resumen para la médica', d => doctor(d, m)));
  box.append(importBox(false));
  box.append(details('sig', 'Cuándo consultar', signals));
  box.append(settingsBox());
}
function partnerBelow(box, m) {
  const c = content(m), t = S.cycle.ptoday, first = [];
  if (t) { (t.help || []).forEach(k => HELP_TIPS[k] && first.push(HELP_TIPS[k])); if (t.pain) first.push(SYM_TIPS.dolor); (t.moods || []).concat(t.symptoms || []).forEach(k => SYM_TIPS[k] && first.push(SYM_TIPS[k])); }
  box.append(tipsBox('Cómo acompañarla hoy', [...first.slice(0, 2), ...pick(c.him, 3 - Math.min(2, first.length))]));
  const card = (title, list, copy) => {
    const b = el('div', 'box ck-msg'); b.append(el('b', null, title));
    const txt = el('p', 'ck-quote', pick(list, 1, ui.rot)[0] || ''); b.append(txt);
    const row = el('div', 'row');
    if (copy) { const cp = el('button', 'primary ghost small', 'Copiar'); cp.type = 'button'; cp.onclick = async () => { try { await navigator.clipboard.writeText(txt.textContent); C.toast('Copiado'); } catch { C.toast('No se pudo copiar'); } }; row.append(cp); }
    const nx = el('button', 'primary ghost small', 'Otro'); nx.type = 'button'; nx.onclick = () => { ui.rot++; view(); }; row.append(nx);
    b.append(row); return b;
  };
  box.append(card('Mensaje para mandarle', c.msgs, true), card('Plan para hoy', c.plans, false));
  box.append(details('why', 'Por qué se puede sentir así', d => { const ul = el('ul', 'tips'); c.why.forEach(x => ul.append(el('li', null, x))); d.append(ul); }));
  box.append(details('more', 'Más ideas', d => { const ul = el('ul', 'tips'); c.him.forEach(x => ul.append(el('li', null, x))); d.append(ul); }));
  box.append(details('sig', 'Cuándo buscar ayuda', signals));
  box.append(el('p', 'hint', 'Cada persona es distinta: lo mejor siempre es preguntarle cómo se siente.'));
}
function signals(d) {
  d.append(el('p', 'ck-lbl', 'Busca atención pronto si:'));
  const a = el('ul', 'tips'); SIGNALS.pronto.forEach(t => a.append(el('li', null, t))); d.append(a);
  d.append(el('p', 'ck-lbl', 'Saca cita si:'));
  const b = el('ul', 'tips'); SIGNALS.cita.forEach(t => b.append(el('li', null, t))); d.append(b);
  d.append(el('p', 'hint', SIGNALS.crisis));
}
function tempChart(m) {
  const pts = S.cycle.logs.filter(x => x.temp != null && x.day >= m.last.start_date).sort((a, b) => a.day < b.day ? -1 : 1);
  const w = el('div');
  if (pts.length < 2) { w.append(el('p', 'hint', PRECISE_TEXT.temp)); w.append(el('p', 'hint', 'Con al menos 2 temperaturas aparece la gráfica.')); return w; }
  const vals = pts.map(p => +p.temp), lo = Math.min(...vals, 36.2) - 0.1, hi = Math.max(...vals, 36.9) + 0.1, L = Math.max(m.len || 28, m.day);
  const X = d => 8 + (between(m.last.start_date, d) / (L - 1)) * 304, Y = t => 8 + (hi - t) / (hi - lo) * 124;
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 320 140'); svg.setAttribute('class', 'ck-chart'); svg.setAttribute('role', 'img');
  const sh = m.sig && m.sig.shift;
  svg.setAttribute('aria-label', 'Temperatura de este ciclo: ' + pts.length + ' registros' + (sh ? ', cambio térmico confirmado el ' + nice(sh.confirmedOn) : ''));
  const add = (tag, at) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); svg.append(n); return n; };
  if (sh) add('line', { x1: 8, x2: 312, y1: Y(sh.cover), y2: Y(sh.cover), stroke: 'rgba(255,255,255,.5)', 'stroke-dasharray': '4 4' });
  if (m.ovu && m.ovu >= m.last.start_date) add('line', { x1: X(m.ovu), x2: X(m.ovu), y1: 6, y2: 134, stroke: '#7fe0b8', 'stroke-width': 1.5, opacity: .7 });
  const good = pts.filter(p => !p.temp_skip);
  add('polyline', { points: good.map(p => X(p.day) + ',' + Y(+p.temp)).join(' '), fill: 'none', stroke: '#ff9ec0', 'stroke-width': 2 });
  pts.forEach(p => add('circle', { cx: X(p.day), cy: Y(+p.temp), r: 3.5, fill: p.temp_skip ? 'none' : '#ff9ec0', stroke: '#ff9ec0' }));
  w.append(svg);
  w.append(el('p', 'hint', sh ? 'Cambio confirmado el ' + nice(sh.confirmedOn) + ' (línea punteada = la más alta de las 6 anteriores). Ovulación estimada: ' + nice(sh.ovu) + '.' : 'Aún no hay cambio térmico confirmado en este ciclo. Los puntos huecos no cuentan.'));
  return w;
}
function accuracy(d, m) {
  const a = m.acc;
  if (!a) { d.append(el('p', 'hint', 'Con 3 ciclos completos te digo qué tanto aciertan las estimaciones.')); return; }
  d.append(el('p', null, 'Tus estimaciones se han desviado en promedio ' + C.plural(a.mae, 'día', 'días') + ' (' + a.n + ' ciclos). ' + a.hits + ' de ' + a.n + ' cayeron dentro del rango.'));
  if (a.simulated) d.append(el('p', 'hint', 'Simulado con tu historial; con el uso se vuelve tu error real.'));
  d.append(el('p', 'hint', 'El rango que ves (±' + m.r + ' días) se ajusta solo con estos resultados.'));
}
function history(d, m) {
  const ul = el('ul', 'list'), days = m.days.slice().reverse();
  days.forEach((x, i) => {
    const prev = days[i + 1], li = el('li'), t = el('div', 't', nice(x.start_date) + ' ' + x.start_date.slice(0, 4));
    const parts = [];
    if (x.end_date) parts.push(C.plural(between(x.start_date, x.end_date) + 1, 'día', 'días') + ' de periodo');
    if (prev) { const g = between(prev.start_date, x.start_date); parts.push('ciclo de ' + g + ' días' + (g < 18 || g > 45 ? ' (no se usa)' : '')); }
    if (x.added_by && x.added_by !== x.user_id) parts.push('lo anotó ' + C.nameOf(x.added_by));
    if (parts.length) t.append(el('small', null, parts.join(' · ')));
    const del = el('button'); del.type = 'button'; del.innerHTML = C.X_ICON; del.setAttribute('aria-label', 'Borrar ' + nice(x.start_date));
    del.onclick = async () => { if (!confirm('¿Borrar esta fecha?')) return; const { error } = await sb.from('cycle_days').delete().eq('id', x.id); if (error) fail(error); else C.refreshSoon(); };
    li.append(t, del); ul.append(li);
  });
  d.append(ul, otherDate());
}
function doctor(d, m) {
  const days = m.days.slice(-13), gaps = days.slice(1).map((x, i) => between(days[i].start_date, x.start_date));
  const lens = days.filter(x => x.end_date).map(x => between(x.start_date, x.end_date) + 1);
  const since = addDays(m.today, -90), logs = S.cycle.logs.filter(x => x.day >= since), count = {};
  logs.forEach(l => { (l.symptoms || []).forEach(k => count[SYMS[k]] = (count[SYMS[k]] || 0) + 1); if (l.pain) count['Dolor ' + PAIN[l.pain - 1].toLowerCase()] = (count['Dolor ' + PAIN[l.pain - 1].toLowerCase()] || 0) + 1; if (l.flow === 4) count['Flujo abundante'] = (count['Flujo abundante'] || 0) + 1; });
  const lines = ['Resumen del ciclo (' + nice(m.today) + ' ' + m.today.slice(0, 4) + ')', 'Último periodo: ' + nice(m.last.start_date) + ' ' + m.last.start_date.slice(0, 4)];
  if (gaps.length) lines.push('Duración del ciclo (' + gaps.length + '): mín ' + Math.min(...gaps) + ', mediana ' + median(gaps) + ', máx ' + Math.max(...gaps) + ' días');
  if (lens.length) lines.push('Duración del periodo: mediana ' + median(lens) + ' días');
  lines.push('Fechas de inicio: ' + days.map(x => x.start_date).join(', '));
  if (m.lut && m.lut.k) lines.push('Fase lútea (ovulación a periodo, ' + m.lut.k + ' ciclos): ~' + m.lut.len + ' días');
  const top = Object.entries(count).sort((a, b) => b[1] - a[1]);
  if (top.length) lines.push('Últimos 90 días: ' + top.map(([k, v]) => k + ' (' + v + ' días)').join(', '));
  const txt = lines.join('\n'), pre = el('pre', 'ck-pre', txt);
  const cp = el('button', 'primary ghost small', 'Copiar resumen'); cp.type = 'button';
  cp.onclick = async () => { try { await navigator.clipboard.writeText(txt); C.toast('Copiado'); } catch { C.toast('No se pudo copiar'); } };
  d.append(el('p', 'hint', 'Se arma en tu teléfono; las notas no se incluyen.'), pre, cp);
}

// ---------- importar ----------
const GUIDE = [
  ['Escribirlas o pegarlas (lo más fácil)', ['Una fecha por línea, por ejemplo "5 al 9 de marzo" o "05/03/2026" (día/mes/año).', 'Con 3 a 6 periodos el cálculo mejora mucho.']],
  ['Salud del iPhone', ['Salud → Resumen → toca tu foto o iniciales.', '"Exportar todos los datos" y guárdalo en Archivos.', 'Elige aquí el ZIP (puede tardar). Solo se leen las fechas de periodo, en tu teléfono. Bórralo al terminar.']],
  ['Clue', ['Menú → Settings → Download my data → Request data.', 'Copia la contraseña que te muestra.', 'En el correo de Clue toca Download data (dura 72 horas).', 'Abre el ZIP con esa contraseña y elige measurements.json (si el teléfono no puede, usa una computadora).']],
  ['Flo', ['Flo → tu avatar → Help → Contact us.', 'Pide tus datos en formato JSON.', 'Cuando lleguen, elige aquí el archivo .json.']],
  ['Google Calendar (en computadora)', ['calendar.google.com → Configuración → Importar y exportar → Exportar.', 'Descomprime, pásate el .ics al teléfono y elígelo aquí.', 'Se toman los eventos que digan periodo, regla o menstruación.']],
  ['Calendario del iPhone', ['No tiene botón de exportar: lo más sencillo es buscar tus eventos y escribir las fechas aquí.', 'Con Mac: Calendario → Archivo → Exportar.']],
  ['Otra app', ['Busca "Exportar datos". Si te da CSV, texto o .ics, elígelo; si no, escribe las fechas.']],
];
function importBox(first) {
  return details('imp', 'Importar fechas de otra app', d => {
    d.append(el('p', 'hint', 'Todo se lee en tu teléfono; solo se guardan las fechas que confirmes.'));
    const g = el('div', 'ck-guide');
    GUIDE.forEach(([t, steps]) => { const x = el('details'); x.append(el('summary', null, t)); const ol = el('ol'); steps.forEach(s => ol.append(el('li', null, s))); x.append(ol); g.append(x); });
    const ta = el('textarea'); ta.rows = 3; ta.placeholder = '5 al 9 de marzo\n2 de abril'; ta.setAttribute('aria-label', 'Fechas para importar');
    const file = el('input'); file.type = 'file'; file.accept = '.ics,.json,.csv,.txt,.zip'; file.setAttribute('aria-label', 'Archivo para importar');
    const go = el('button', 'primary', 'Revisar fechas'); go.type = 'button';
    const out = el('div');
    go.onclick = () => C.busy(go, async () => {
      try {
        const I = await import('./cycle-import.js'), today = dayIn(TZ);
        let ranges = [], note = '';
        if (ta.value.trim()) ranges = ranges.concat(I.parseText(ta.value, today));
        const f = file.files[0];
        if (f) {
          const name = f.name.toLowerCase();
          if (name.endsWith('.zip')) {
            if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador no puede abrir ZIP; escribe las fechas');
            ranges = ranges.concat([...await I.healthFromZip(f)].map(x => [x, null]));
          } else {
            const text = await f.text();
            if (name.endsWith('.ics')) { const r = I.parseICS(text, today); ranges = ranges.concat(r.ranges); if (r.recurring) note = r.recurring + ' eventos repetidos se omitieron.'; }
            else if (name.endsWith('.json')) { let j; try { j = JSON.parse(text); } catch { throw new Error('Ese .json no se pudo leer'); } ranges = ranges.concat(I.parseJSON(j, today) || []); }
            else ranges = ranges.concat(I.parseText(text, today));
          }
        }
        const mine = S.cycle.days.filter(x => x.user_id === ME());
        ui.imp = I.group(ranges, mine, today);
        out.replaceChildren(preview(ui.imp, note));
      } catch (e) { fail(e); }
    });
    d.append(g, ta, file, go, out);
    if (ui.imp) out.append(preview(ui.imp, ''));
  });
}
function preview(rows, note) {
  const w = el('div', 'box');
  if (!rows.length) { w.append(el('p', 'hint', 'No encontré fechas. Prueba con una por línea, como "5 al 9 de marzo".')); return w; }
  const FLAG = { ya: 'ya está registrado', cerca: 'muy cerca de otro', largo: 'más de 10 días' };
  const ul = el('ul', 'list');
  const boxes = rows.map(r => {
    const li = el('li'), l = el('label', 'check'), i = el('input'); i.type = 'checkbox'; i.checked = !r.flag;
    l.append(i, document.createTextNode(nice(r.start_date) + ' ' + r.start_date.slice(0, 4) + (r.end_date ? ' – ' + nice(r.end_date) : '') + (r.flag ? ' (' + FLAG[r.flag] + ')' : '')));
    li.append(l); ul.append(li); return i;
  });
  const save = el('button', 'primary', 'Guardar'); save.type = 'button';
  const count = () => { save.textContent = 'Guardar ' + C.plural(boxes.filter(b => b.checked).length, 'periodo', 'periodos'); };
  boxes.forEach(b => b.onchange = count); count();
  save.onclick = () => C.busy(save, async () => {
    const pick = rows.filter((r, i) => boxes[i].checked).map(r => ({ couple_id: S.me.couple_id, user_id: ME(), start_date: r.start_date, end_date: r.end_date }));
    if (!pick.length) return;
    const { error } = await sb.from('cycle_days').upsert(pick, { onConflict: 'user_id,start_date', ignoreDuplicates: true });
    if (error) { fail(error); return; }
    ui.imp = null; ui.open.delete('imp'); C.toast('Importado 🌸'); C.refreshSoon();
  });
  w.append(el('b', null, 'Revisa antes de guardar'), ul);
  if (note) w.append(el('p', 'hint', note));
  w.append(save);
  return w;
}

// ---------- escribir fechas ----------
function otherDate() {
  const f = el('form', 'row ck-other'), inp = el('input'); inp.type = 'date'; inp.required = true; inp.max = dayIn(TZ); inp.setAttribute('aria-label', 'Primer día de un periodo pasado');
  const ok = el('button', 'primary small', 'Agregar'); ok.type = 'submit';
  f.append(inp, ok);
  f.onsubmit = e => { e.preventDefault(); C.busy(ok, () => addStart(inp.value)); };
  const w = el('div'); w.append(el('p', 'hint', 'Agregar el primer día de un periodo pasado:'), f); return w;
}
async function addStart(d, owner = ME()) {
  const hers = S.cycle.days.filter(x => x.user_id === owner), near = hers.find(x => Math.abs(between(x.start_date, d)) < 15 && x.start_date !== d);
  if (near && !confirm('Hay un periodo registrado el ' + nice(near.start_date) + '. ¿Es otro periodo distinto?')) return;
  const { error } = await sb.from('cycle_days').insert({ couple_id: S.me.couple_id, user_id: owner, start_date: d });
  if (error) { fail(/duplicate|unique/i.test(error.message) ? new Error('Esa fecha ya está registrada') : /row-level|42501|permission/i.test(error.message) ? new Error(C.nameOf(owner) + ' ya no tiene activado que anotes fechas') : error); return; }
  ui.sel = null; C.toast('Registrado 🌸'); C.refreshSoon();
  if (owner !== ME()) C.notify('Se anotó una fecha en tu calendario 🌸', 'ciclo');
  else if (settingsOf(ME()).share && d === dayIn(TZ)) C.notify('Hay una actualización en el calendario 🌸', 'ciclo');
}
async function setEnd(rec, d, owner = ME()) {
  const { error } = await sb.from('cycle_days').update({ end_date: d }).eq('id', rec.id);
  if (error) { fail(error); return; }
  ui.sel = null; C.toast('Guardado 🌸'); C.refreshSoon();
  if (owner !== ME()) C.notify('Se anotó una fecha en tu calendario 🌸', 'ciclo');
}

// ---------- compartir y ajustes ----------
function settingsBox() {
  return details('set', 'Compartir y ajustes', b => {
    const st = settingsOf(ME()), p = C.partner(), pn = p ? p.name : 'mi pareja';
    const save = async (patch, ok) => {
      const { error } = await sb.from('cycle_settings').upsert({ user_id: ME(), couple_id: S.me.couple_id, ...patch, tz: TZ });
      if (error) { fail(error); return false; }
      C.toast(ok || 'Guardado'); C.refreshSoon(); return true;
    };
    const toggle = (label, key, help, needs7) => {
      if (needs7 && !S.cycle.v7) return;
      const lab = el('label', 'check'), inp = el('input'); inp.type = 'checkbox'; inp.checked = !!st[key];
      inp.onchange = async () => {
        if (!await save({ [key]: inp.checked }, inp.checked ? 'Activado' : 'Desactivado')) { inp.checked = !inp.checked; return; }
        if (key === 'share' && inp.checked) C.notify('Te compartió algo nuevo 💗', 'ciclo');
      };
      lab.append(inp, document.createTextNode(label)); b.append(lab);
      if (help) b.append(el('p', 'hint', help));
    };
    b.append(el('p', 'ck-lbl', 'Con ' + pn));
    toggle('Compartir mi calendario', 'share', 'Verá la fase, las fechas estimadas y consejos para acompañarte. Nunca ve tu temperatura, LH ni moco.');
    if (st.share) {
      toggle('Compartir mi ánimo', 'share_mood', null, true);
      toggle('Compartir síntomas y dolor', 'share_symptoms', '"Me ayudaría" siempre le llega si compartes. Puedes marcar un día como "solo para mí".', true);
      toggle('Avisarle cuando empiecen tus días fértiles', 'notify_fertile', 'El aviso dice "Hay una fase nueva en el calendario".');
      if ('partner_log' in st) toggle('Permitir que ' + pn + ' anote cuándo te baja y cuándo se te quita', 'partner_log', 'Solo fechas de inicio y fin; nunca síntomas, notas ni temperatura. Te llega un aviso cuando anota algo, ves quién anotó cada fecha y puedes corregirla o borrarla.');
      else if (st.user_id) b.append(el('p', 'hint', 'Para permitir que ' + pn + ' anote fechas falta correr schema10.sql en Supabase.'));
    }
    b.append(el('p', 'ck-lbl', 'Para ti'));
    toggle('Avisarme 2 días antes', 'remind', 'El aviso dice "tu próximo ciclo", sin más detalles.');
    if (S.cycle.v7) {
      b.append(el('p', 'ck-lbl', 'Modo'));
      const seg = el('div', 'seg');
      [['normal', 'Normal'], ['hormonal', 'Anticonceptivo hormonal'], ['paused', 'Pausa']].forEach(([v, t]) => {
        const x = el('button', null, t); x.type = 'button'; x.setAttribute('aria-pressed', String((st.mode || 'normal') === v));
        x.onclick = () => save({ mode: v }); seg.append(x);
      });
      b.append(seg, el('p', 'hint', 'Hormonal: no se calculan días fértiles. Pausa: embarazo, lactancia o lo que sea; no se guarda el motivo.'));
      toggle('Modo preciso (temperatura, LH, moco)', 'precise', PRECISE_TEXT.disclaimer, true);
      if (st.precise) b.append(el('p', 'hint', PRECISE_TEXT.temp), el('p', 'hint', PRECISE_TEXT.lh), el('p', 'hint', 'Tip: pon una alarma diaria en tu teléfono para tomarla a la misma hora.'));
    }
    const wipe = el('button', 'link danger', 'Borrar todo mi calendario'); wipe.type = 'button';
    wipe.onclick = async () => {
      if (!confirm('¿Borrar todas tus fechas, registros y ajustes del ciclo? No se puede deshacer.')) return;
      const rs = await Promise.all([
        sb.from('cycle_days').delete().eq('user_id', ME()),
        sb.from('cycle_logs').delete().eq('user_id', ME()),
        sb.from('cycle_predictions').delete().eq('user_id', ME()),
      ]);
      // Se intenta borrar todo aunque la carga haya fallado; solo se perdona la tabla que no existe.
      rs.forEach(r => { if (r.error && /does not exist|schema cache|Could not find/i.test(r.error.message || '')) r.error = null; });
      const r2 = await sb.from('cycle_settings').delete().eq('user_id', ME());
      const err = rs.find(r => r.error)?.error || r2.error;
      if (err) fail(err); else { C.toast('Calendario borrado'); ui.month = ui.sel = null; await load(); render(); view(); }
    };
    b.append(wipe);
  });
}
