// Calendario del ciclo: sección principal. Ella registra; la app estima con su historial
// (y, si quiere, con temperatura/LH/moco). Su pareja solo lo ve si ella activa "Compartir".
import { TIME_ZONE } from './config.js';
import { predict, precise, addDays, between, faseRetraso } from './cycle-calc.js';
import { CONTENT, HELP_TIPS, SYM_TIPS, SIGNALS, PRECISE_TEXT } from './cycle-content.js';
import { marks as intimMarks, ecDays, dayBlock as intimDay, faltan as intimFaltan, abrirRelacion, abrirPastilla } from './intimidad.js';
import { init as initTabs, irA } from './cy-tabs.js';

export const TABLES = ['cycle_days', 'cycle_settings', 'cycle_logs', 'cycle_predictions'];
let C, sb, S, $, el;
const ME = () => S.user.id;
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const dayIn = tz => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date()); } catch { return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date()); } };
const D = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const nice = s => D(s).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
const niceW = s => D(s).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
const range = (a, b) => a === b ? nice(a) : a.slice(0, 7) === b.slice(0, 7) ? D(a).getDate() + '–' + nice(b) : nice(a) + ' – ' + nice(b);
// Errores de la base o de la red dichos en claro.
function why(e) {
  const m = String((e && e.message) || e || '');
  if (/failed to fetch|networkerror|load failed/i.test(m)) return 'Sin conexión. Revisa tu internet e inténtalo otra vez.';
  if (/duplicate|unique/i.test(m)) return 'Esa fecha ya está registrada';
  if (/row-level|42501|permission denied/i.test(m)) return 'No tienes permiso para cambiar esto';
  if (/does not exist|schema cache|could not find/i.test(m)) return 'Esta parte aún se está preparando';
  if (/violates/i.test(m)) return 'Ese dato no se pudo guardar. Revísalo.';
  return C.errText(e);
}
const fail = e => C.toast(why(e));
const partnerName = () => C.partner()?.name || 'tu pareja';
const cap = t => t[0].toUpperCase() + t.slice(1);
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

const PHASES = {
  menstrual: { name: 'Menstruación', color: '#ff7a9c' },
  folicular: { name: 'Fase folicular', color: '#8fb8ff' },
  fertil: { name: 'Días fértiles', color: '#7fe0b8' },
  lutea: { name: 'Fase lútea', color: '#c7a6ff' },
  premenstrual: { name: 'Antes del periodo', color: '#ffb37a' },
  tarde: { name: 'Retraso', color: '#ffd36b' },
  // Retraso dentro de 7 días con pastilla de emergencia: neutro, sin rojo ni alerta.
  pastilla: { name: 'Tras la pastilla', color: '#b9b4cc' },
  normal: { name: 'Entre periodos', color: '#8fb8ff' },
  sin_datos: { name: 'Sin estimación', color: '#b9b4cc' },
};
const phaseOf = m => m.reason === 'paused' && m.phase !== 'menstrual' ? { name: 'En pausa', color: '#b9b4cc' } : PHASES[m.phase] || PHASES.sin_datos;
const FLOW = ['Manchado', 'Ligero', 'Medio', 'Abundante'], PAIN = ['Leve', 'Medio', 'Fuerte'];
const MOODS = { tranquila: 'Tranquila', feliz: 'Feliz', con_energia: 'Con energía', sensible: 'Sensible', irritable: 'Irritable', triste: 'Triste', ansiosa: 'Ansiosa', cansada: 'Cansada' };
const SYMS = { cabeza: 'Dolor de cabeza', espalda: 'Dolor de espalda', hinchazon: 'Hinchazón', senos: 'Senos sensibles', nauseas: 'Náuseas', antojos: 'Antojos', acne: 'Acné', sueno_malo: 'Dormí mal', digestion: 'Digestión' };
const HELP = { abrazo: 'Un abrazo', platicar: 'Platicar', espacio: 'Espacio', distraccion: 'Distraerme', antojo: 'Un antojo', descanso: 'Descansar' };

// Estado de la vista que sobrevive a cada render.
const ui = { month: null, sel: null, open: new Set(), rot: { msg: 0, plan: 0 }, imp: null, impText: '', saved: '', own: false, undo: null, down: false, redraw: 0, dir: 0, pop: null };

export function setup(ctx) {
  C = ctx; ({ sb, S, $, el } = ctx); $('cycleCard').onclick = () => { irCiclo(); C.showView('cycle'); };
  document.addEventListener('pointerdown', () => ui.down = true, true);
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => ui.down = false, true);
  initTabs();
}
// Lo que llega "al ciclo" (tarjeta de Inicio, aviso) abre la parte Ciclo, no la última que se vio.
export const irCiclo = () => irA('ciclo');
// Mientras se escribe no se redibuja: aplica a Ciclo y a Más.
const enCiclo = a => !!a && ($('cycleBody').contains(a) || $('cycleMore').contains(a));

export async function load() {
  const cid = S.me.couple_id;
  const [d, st] = await Promise.all([
    sb.from('cycle_days').select('*').eq('couple_id', cid).order('start_date', { ascending: false }).limit(200),
    sb.from('cycle_settings').select('*').eq('couple_id', cid),
  ]);
  // Sin red o con un error pasajero conservamos lo último cargado; si no hay nada, se queda vacío.
  if (d.error || st.error) { if (!S.cycle) S.cycle = null; return; }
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
      if (!r.error && Array.isArray(r.data)) cy.ptoday = [...r.data].sort((a, b) => a.day < b.day ? 1 : -1).find(shared) || null;
    }
  }
  S.cycle = cy;
}

const shared = t => !!(t.help?.length || t.moods?.length || t.symptoms?.length || t.pain || t.note);

// ---------- modelo ----------
// Ella: con fechas propias. Quien solo tocó "registrar mi ciclo" sin anotar nada sigue viendo el que le comparten.
function ownerId() {
  if (!S.cycle) return null;
  const p = C.partner(), theirs = !!p && S.cycle.settings.some(x => x.user_id === p.user_id && x.share);
  if (ui.own || S.cycle.days.some(x => x.user_id === ME()) || (!theirs && S.cycle.settings.some(x => x.user_id === ME()))) return ME();
  return theirs ? p.user_id : null;
}
const canLog = owner => owner === ME() || (owner && settingsOf(owner).share && settingsOf(owner).partner_log === true);
const settingsOf = id => S.cycle.settings.find(x => x.user_id === id) || { share: false, remind: true, mode: 'normal' };
function model(owner) {
  const days = S.cycle.days.filter(x => x.user_id === owner).sort((a, b) => a.start_date < b.start_date ? -1 : 1);
  // Ella usa la zona del teléfono (si viajó, "hoy" cambia); la tz guardada solo sirve para la pareja.
  const st = settingsOf(owner), today = dayIn(owner === ME() ? TZ : (st.tz || TIME_ZONE)), mode = st.mode || 'normal';
  if (!days.length) return null;
  let m;
  const ec = ecDays(owner);
  if (owner === ME()) m = precise(days, st.precise ? S.cycle.logs : [], today, mode, S.cycle.preds.filter(p => p.user_id === owner), ec);
  else {
    // Mismo ajuste de rango que ve ella (sus aciertos), sin sus registros privados.
    m = precise(days, [], today, mode, S.cycle.preds.filter(p => p.user_id === owner), ec);
    const sig = m && m.predictable && mode === 'normal' && S.cycle.preds.find(p => p.user_id === owner && p.cycle_start === m.last.start_date && p.method !== 'cal');
    if (sig) {
      const next = sig.next_date, ovu = sig.ovu || addDays(next, -13);
      const phase = today > sig.hi ? faseRetraso(m.aeEnCiclo, Math.max(0, between(next, today))) : m.phase === 'menstrual' ? 'menstrual' : between(today, next) <= 5 ? 'premenstrual' : today > ovu ? 'lutea' : today >= addDays(ovu, -5) ? 'fertil' : 'folicular';
      m = { ...m, method: sig.method, next, nextLo: sig.lo, nextHi: sig.hi, r: between(next, sig.hi), ovu, fertA: addDays(ovu, -5), fertB: ovu, wideA: addDays(ovu, -5), wideB: addDays(ovu, 1), phase, late: Math.max(0, between(next, today)) };
    }
  }
  return m && { ...m, days, today, mode, st };
}
const logOf = d => S.cycle.logs.find(x => x.day === d);
// Lo que usa intimidad.js: días fértiles estimados del calendario que se ve (null si no hay estimación) y días de inicio del mismo ciclo.
export function fertileOn(day) {
  if (!S.cycle) return null;
  const owner = ownerId(), m = owner && model(owner);
  if (!m || !m.predictable) return null;
  const info = dayInfo(m, owner === ME());
  return info.fert.has(day) ? 'fertil' : info.wide.has(day) ? 'quiza' : info.per.has(day) ? 'periodo' : null;
}
// Quién tiene el ciclo (para "quién la tomó"): yo si tengo datos propios; si no, la pareja si me comparte; si no se sabe, yo.
export function holder() {
  const has = id => S.cycle.days.some(x => x.user_id === id) || S.cycle.settings.some(x => x.user_id === id);
  const p = C.partner();
  return S.cycle && !has(ME()) && p && has(p.user_id) ? p.user_id : ME();
}
const imMark = (k, t) => { const s = el('span', 'ck-im ' + k, t); s.setAttribute('aria-hidden', 'true'); return s; };
export function startDays() {
  if (!S.cycle) return [];
  const owner = ownerId();
  return owner ? S.cycle.days.filter(x => x.user_id === owner).map(x => x.start_date) : [];
}

// Guarda la predicción del ciclo actual: 'cal' queda congelada (mide aciertos); la de señales se actualiza.
async function savePreds(m) {
  if (!S.cycle.v7 || !m.predictable || m.mode !== 'normal') return;
  const cal = predict(m.days, m.today, m.mode, ecDays(m.last.user_id)), start = m.last.start_date;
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
  const su = mine ? 'Tu periodo' : 'Su periodo';
  if (m.phase === 'menstrual') {
    const dia = 'Día ' + m.day + (mine ? ' del periodo' : ' de su periodo');
    // Estimado, siempre como rango: de su duración más corta a la más larga (sin historial, 4 a 6 días).
    if (m.bleeding && m.endHi && m.today <= m.endHi) return dia + ' · podría terminar ' + (m.today >= m.endLo ? 'estos días' : range(m.endLo, m.endHi));
    return dia;
  }
  if (!m.predictable) {
    if (m.reason === 'paused') return 'Estimación en pausa';
    if (m.reason === 'long') return 'Los últimos ciclos fueron muy largos: no se estiman fechas';
    if (m.reason === 'stale') return 'Hace más de 60 días del último inicio anotado';
    return 'Sin estimación por ahora';
  }
  if (m.phase === 'pastilla') return 'La pastilla de emergencia puede mover el periodo unos días';
  // Más de 7 días de retraso después de una pastilla: se sugiere la prueba, sin alarma.
  if (m.phase === 'tarde' && m.aeEnCiclo) return 'Se retrasó más de 7 días después de la pastilla: conviene una prueba de embarazo';
  if (m.phase === 'tarde') return su + ' se esperaba ' + range(m.nextLo, m.nextHi) + ' · ' + C.plural(m.late, 'día', 'días') + ' de retraso';
  if (m.today >= m.nextLo) return su + ' puede llegar estos días · ' + range(m.nextLo, m.nextHi);
  return (mine ? 'Periodo' : su) + ' en ' + C.plural(between(m.today, m.next), 'día', 'días') + ' · ' + range(m.nextLo, m.nextHi);
}
export function render() {
  const card = $('cycleCard'), owner = ownerId(), m = owner && model(owner);
  card.hidden = !m;
  const tab = document.querySelector('#tabbar [data-view="cycle"]');
  const row = document.querySelector('#v-more [data-go="cycle"]'); if (row) row.hidden = true; // ya es pestaña principal
  if (tab && tab.hidden) { tab.hidden = false; C.placePill && C.placePill(); }
  if (m) {
    const ph = phaseOf(m), mine = owner === ME();
    card.style.setProperty('--ph', ph.color);
    $('cycleKicker').textContent = (mine ? 'Tu ciclo' : 'Ciclo de ' + C.nameOf(owner)) + (m.day > 60 ? '' : ' · día ' + m.day);
    $('cyclePhase').textContent = ph.name;
    $('cycleTip').textContent = nextText(m, mine);
  }
  if ($('v-cycle').hidden) return;
  const a = document.activeElement;
  if (enCiclo(a) && /INPUT|TEXTAREA/.test(a.tagName) && a.type !== 'checkbox') return; // no interrumpir mientras escribe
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
// Al redibujar se conserva el foco (teclado y lector de pantalla no saltan al inicio).
function view() {
  const a = document.activeElement, id = x => x.tagName + '|' + (x.getAttribute('aria-label') || x.textContent);
  const cont = [$('cycleBody'), $('cycleMore')].find(c => a && c.contains(a));
  let key = null, nth = 0;
  if (cont && /BUTTON|SUMMARY/.test(a.tagName)) { key = id(a); nth = [...cont.querySelectorAll(a.tagName)].filter(x => id(x) === key).indexOf(a); }
  draw($('cycleBody'), $('cycleMore'));
  if (key) [...cont.querySelectorAll('button,summary')].filter(x => id(x) === key)[nth]?.focus({ preventScroll: true });
}
// box = Ciclo (hoy, calendario, aviso); more = Más (lo de cada quien, debajo de los selectores).
function draw(box, more) {
  box.replaceChildren(); more.replaceChildren();
  if (!S.cycle) { for (const x of [box, more]) x.append(el('p', 'hint notice', 'Esta parte aún se está preparando. Vuelve en un ratito.')); return; }
  const owner = ownerId();
  if (!owner) { box.append(calendar(blank(), false)); intro(box); emptyMore(more, 'Aquí verás consejos para acompañarla cuando ' + partnerName() + ' comparta su ciclo. Para registrar el tuyo, ve a la parte Ciclo.'); return; }
  const mine = owner === ME(), m = model(owner);
  if (!S.cycle.v7 && mine) box.append(el('p', 'hint notice', 'El registro diario, el modo preciso y los aciertos aún se están preparando.'));
  if (!m) {
    if (!ui.month) ui.month = dayIn(TZ).slice(0, 7);
    box.append(calendar(blank(), false));
    if (!mine) {
      // Comparte pero todavía no anota fechas: nunca ofrecer "Hoy me bajó" (se anotaría a la otra persona).
      box.append(el('p', 'q', C.nameOf(owner) + ' ya comparte su calendario, pero todavía no hay fechas.'));
      if (canLog(owner)) { const b = el('button', 'primary', 'Le bajó hoy'); b.type = 'button'; b.onclick = () => C.busy(b, () => addStart(dayIn(TZ), owner)); box.append(b); }
      if (S.cycle.settings.some(x => x.user_id === ME())) box.append(ownLink());
      emptyMore(more, 'Cuando haya fechas, aquí verás consejos para acompañarla.');
      return;
    }
    box.append(el('p', 'q', 'Registra el primer día de tu último periodo para empezar.'));
    const b = el('button', 'primary', 'Hoy me bajó'); b.type = 'button'; b.onclick = () => C.busy(b, () => addStart(dayIn(TZ)));
    box.append(b, undoBar(), otherDate(), importBox(true));
    if (ui.own) { const back = el('button', 'link', 'Volver al ciclo de ' + partnerName()); back.type = 'button'; back.onclick = () => { ui.own = false; render(); view(); }; box.append(back); }
    emptyMore(more, 'Con tu primera fecha, aquí aparecerán tus consejos e historial.');
    more.append(settingsBox());
    return;
  }
  if (!ui.month) ui.month = m.today.slice(0, 7);
  if (ui.sel && ui.sel > m.today) ui.sel = null;
  if (mine) savePreds(m).catch(() => {});
  box.append(todayCard(m, mine, owner), calendar(m, mine, canLog(owner), true));
  box.append(el('p', 'hint warn', 'Fechas estimadas con ' + (mine ? 'tu' : 'su') + ' historial. No es un método anticonceptivo ni sustituye a una médica.'));
  if (mine) {
    if (m.days.length < 3 && !ui.open.has('imp')) {
      const nudge = el('button', 'link', '¿Tienes fechas anteriores en otra app? Importarlas'); nudge.type = 'button';
      nudge.onclick = () => { ui.open.add('imp'); irA('mas'); view(); $('cycleMore').querySelector('[data-k="imp"] > summary')?.focus({ preventScroll: true }); $('cycleMore').querySelector('[data-k="imp"]')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
      box.append(nudge);
    }
    ownerBelow(more, m);
  } else partnerBelow(more, m);
}
// Parte Más cuando todavía no hay datos: una explicación y lo que sirve aun sin fechas.
function emptyMore(more, text) { more.append(el('p', 'hint', text), details('sig', 'Cuándo consultar', signals)); }
function ownLink() {
  const b = el('button', 'link', 'Registrar mi propio ciclo'); b.type = 'button';
  b.onclick = () => { ui.own = true; ui.sel = ui.month = null; irCiclo(); render(); view(); window.scrollTo(0, 0); };
  return b;
}

const blank = () => { const t = dayIn(TZ); if (!ui.month) ui.month = t.slice(0, 7); return { days: [], today: t, predictable: false }; };
function intro(box) {
  const name = partnerName(), card = el('section', 'glass ck-intro');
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
  box.append(b, el('p', 'hint', 'Solo tú puedes registrarlo. ' + cap(name) + ' lo ve únicamente si activas "Compartir", y lo puedes apagar o borrar cuando quieras.'));
}

// ---------- calendario mensual ----------
function dayInfo(m, mine) {
  const per = new Set(), est = new Set(), rng = new Set(), fert = new Set(), ovu = new Set(), wide = new Set();
  m.days.forEach((x, i) => {
    const last = i === m.days.length - 1;
    const end = x.end_date || (last ? (m.bleeding ? m.today : addDays(x.start_date, m.plen - 1)) : addDays(x.start_date, m.plen - 1));
    for (let d = x.start_date; d <= end && d <= m.today; d = addDays(d, 1)) per.add(d);
  });
  const fin = new Set();
  // Periodo en curso: los días que podrían faltar se ven como estimados, y del más corto al más largo, "podría terminar".
  if (m.bleeding && m.endHi) {
    for (let d = addDays(m.today, 1); d <= m.endHi; d = addDays(d, 1)) est.add(d);
    for (let d = m.endLo; d <= m.endHi; d = addDays(d, 1)) if (d >= m.today) fin.add(d);
  }
  if (m.predictable) {
    for (let k = 0; k < 3; k++) {
      const len = m.len || between(m.last.start_date, m.next), c = addDays(m.next, k * len), r = Math.min(9, m.r + k);
      for (let i = -r; i <= r; i++) { const d = addDays(c, i); if (d > m.today) rng.add(d); }
      for (let i = 0; i < m.plen; i++) { const d = addDays(c, i); if (d > m.today) est.add(d); }
      // Podría terminar: todo el rango de duraciones (del periodo más corto al más largo), solo días futuros.
      for (let i = m.durLo; i <= m.durHi; i++) { const d = addDays(c, i - 1); if (d > m.today) fin.add(d); }
      if (m.ovu) {
        const o = addDays(m.ovu, k * len); ovu.add(o); for (let i = -5; i <= 0; i++) fert.add(addDays(o, i));
        // Rango amplio: por la incertidumbre, estos días tampoco se pueden descartar.
        const a = k ? addDays(o, -5 - r) : m.wideA, b = k ? addDays(o, r) : m.wideB;
        for (let d = a; a && d <= b; d = addDays(d, 1)) wide.add(d);
      }
    }
  }
  const logs = new Set(mine ? S.cycle.logs.map(x => x.day) : []);
  return { per, est, rng, fert, ovu, wide, logs, fin };
}
// tocaPasado: se pueden tocar los días pasados y hoy aunque no se pueda anotar el ciclo (para relación y pastilla).
function calendar(m, mine, log = mine, tocaPasado = false) {
  const info = dayInfo(m, mine), im = intimMarks(), wrap = el('section', 'glass ck-cal');
  const [y, mo] = ui.month.split('-').map(Number);
  const first = (m.days[0] ? m.days[0].start_date : m.today).slice(0, 7), lastM = addDays(m.today, 100).slice(0, 7);
  const head = el('div', 'ck-head'), monthName = cap(new Date(y, mo - 1, 1).toLocaleDateString('es-MX', { month: 'long' })) + ' ' + y, title = el('b', null, monthName);
  title.setAttribute('aria-live', 'polite');
  const nav = (txt, delta, lbl) => {
    const b = el('button', 'ck-nav', txt); b.type = 'button'; b.setAttribute('aria-label', lbl);
    const t = new Date(y, mo - 1 + delta, 1), key = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
    b.disabled = key < first || key > lastM;
    b.onclick = () => { ui.month = key; ui.dir = delta; view(); };
    return b;
  };
  head.append(nav('‹', -1, 'Mes anterior'), title, nav('›', 1, 'Mes siguiente'));
  const grid = el('div', 'ck-grid'); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Calendario de ' + monthName);
  // Al cambiar de mes, los días entran del lado hacia donde se avanzó (una sola vez).
  if (ui.dir) { grid.style.setProperty('--dx', ui.dir * 28 + 'px'); grid.classList.add('slide'); ui.dir = 0; }
  for (const w of ['L', 'M', 'M', 'J', 'V', 'S', 'D']) { const h = el('span', 'ck-wd', w); h.setAttribute('aria-hidden', 'true'); grid.append(h); }
  const off = (new Date(y, mo - 1, 1).getDay() + 6) % 7, n = new Date(y, mo, 0).getDate();
  // Las semanas se completan con los días del mes anterior y del siguiente (tenues, solo para ver; se tocan en su mes).
  const first1 = ui.month + '-01', total = Math.ceil((off + n) / 7) * 7;
  for (let i = 0; i < total; i++) {
    const d = addDays(first1, i - off), otro = d.slice(0, 7) !== ui.month, dd = +d.slice(8);
    const b = el(otro ? 'span' : 'button', 'ck-d' + (otro ? ' otro' : ''), String(dd)); if (!otro) b.type = 'button';
    const tags = [];
    if (info.per.has(d)) { b.classList.add('per'); tags.push('periodo'); }
    else if (info.est.has(d)) { b.classList.add('est'); tags.push('periodo estimado'); }
    else if (info.rng.has(d)) { b.classList.add('rng'); tags.push('posible periodo'); }
    if (!info.per.has(d) && info.fert.has(d)) { b.classList.add('fert'); tags.push('fértil'); }
    else if (!info.per.has(d) && !info.est.has(d) && info.wide.has(d)) { b.classList.add('maybe'); tags.push('posiblemente fértil'); }
    if (info.ovu.has(d)) { b.classList.add('ovu'); tags.push('ovulación estimada'); }
    if (info.logs.has(d)) { b.classList.add('lg'); tags.push('con registro'); }
    if (info.fin.has(d)) { b.classList.add('fin'); tags.push('podría terminar el periodo'); }
    // Intimidad: corazón (relación) y pastilla (AE). Son marcas pequeñas, sin texto visible.
    if (im.rel.has(d)) { b.classList.add('rel'); tags.push('relación'); b.append(imMark('rel', '♥')); }
    if (im.ec.has(d)) { b.classList.add('ec'); tags.push('pastilla de emergencia'); b.append(imMark('ec', '')); }
    if (d === m.today) { b.classList.add('now'); tags.push('hoy'); }
    const tap = log || tocaPasado;
    if (otro) { b.setAttribute('aria-hidden', 'true'); b.classList.remove('now'); grid.append(b); continue; }
    if (d === (ui.sel || m.today) && tap) b.setAttribute('aria-pressed', 'true');
    if (d === ui.pop) { b.classList.add('pop'); ui.pop = null; }
    b.setAttribute('aria-label', niceW(d) + (tags.length ? ', ' + tags.join(', ') : ''));
    if (!tap || d > m.today) b.disabled = true;
    // Hoy sin permiso de anotar el ciclo abre su tarjeta (para relación y pastilla); con permiso, hoy es la tarjeta normal.
    else b.onclick = () => { ui.sel = log && d === m.today ? null : d; ui.pop = d; view(); };
    grid.append(b);
  }
  const lg = el('div', 'ck-legend');
  const keys = [['per', 'Periodo']];
  if (m.predictable) keys.push(['est', 'Estimado'], ['rng', 'Posible periodo']);
  if (info.fert.size) keys.push(['fert', 'Fértil'], ['maybe', 'Quizá fértil'], ['ovu', 'Ovulación']);
  if (info.logs.size) keys.push(['lg', 'Con registro']);
  if (info.fin.size) keys.push(['fin', 'Podría terminar']);
  if (im.rel.size) keys.push(['rel', 'Relación']);
  if (im.ec.size) keys.push(['ec', 'Pastilla']);
  const item = ([k, t]) => { const s = el('span'); s.append(el('i', k), document.createTextNode(t)); return s; };
  const fija = ['per', 'est', 'fin', 'fert', 'ovu'], extra = keys.filter(([k]) => !fija.includes(k));
  keys.filter(([k]) => fija.includes(k)).forEach(k => lg.append(item(k)));
  if (ui.month !== m.today.slice(0, 7) || ui.sel) { const b = el('button', 'link', 'Hoy'); b.type = 'button'; b.onclick = () => { ui.month = m.today.slice(0, 7); ui.sel = null; view(); }; lg.append(b); }
  if (extra.length) {
    // Las marcas secundarias quedan detrás del "?".
    const d = el('details', 'ck-more'); d.open = ui.open.has('lg'); d.ontoggle = () => { d.open ? ui.open.add('lg') : ui.open.delete('lg'); };
    const s = el('summary', null, 'Más marcas');
    const box = el('div'); extra.forEach(k => box.append(item(k))); d.append(s, box); lg.append(d);
  }
  wrap.append(head, grid, lg);
  return wrap;
}

// ---------- tarjeta única: hoy (o el día elegido) ----------
function ring(m) {
  const ph = phaseOf(m), L = Math.max(m.len || 28, m.day), R = 44, P = 2 * Math.PI * R;
  const old = !m.predictable && m.day > 60, frac = old ? 0.001 : Math.min(1, m.day / L);
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 104 104'); svg.setAttribute('class', 'ck-ring'); svg.setAttribute('aria-hidden', 'true');
  const c = (stroke, dash, w) => { const x = document.createElementNS(NS, 'circle'); x.setAttribute('cx', 52); x.setAttribute('cy', 52); x.setAttribute('r', R); x.setAttribute('fill', 'none'); x.setAttribute('stroke', stroke); x.setAttribute('stroke-width', w); if (dash) { x.setAttribute('stroke-dasharray', dash); x.setAttribute('stroke-linecap', 'round'); x.setAttribute('transform', 'rotate(-90 52 52)'); } return x; };
  svg.append(c('rgba(255,255,255,.14)', null, 8), c(ph.color, (P * frac).toFixed(1) + ' ' + P.toFixed(1), 8));
  const box = el('div', 'ck-ringbox'); box.append(svg);
  const t = el('div', 'ck-ringtxt'); t.append(el('small', null, 'día'), el('b', null, old ? '—' : String(m.day))); box.append(t);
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
  const ph = phaseOf(m), card = el('section', 'glass ck-today');
  card.style.setProperty('--ph', ph.color);
  const sel = ui.sel;
  if (sel) return pastDay(card, m, sel, owner);
  const top = el('div', 'ck-top'), txt = el('div');
  txt.append(el('small', 'ck-kick', mine ? 'Hoy' : 'Ciclo de ' + C.nameOf(m.last.user_id)), el('b', 'ck-phase', ph.name), el('p', 'ck-next', nextText(m, mine)));
  if (m.predictable && m.phase !== 'menstrual') {
    const conf = el('p', 'ck-conf', 'Confianza ' + m.confidence + (!mine ? '' : m.method && m.method !== 'cal' ? (m.confirmed ? ' · ovulación confirmada' : ' · con tus señales') : m.n < 3 ? ' · mejora al anotar más periodos' : ''));
    txt.append(conf);
  }
  top.append(ring(m), txt); card.append(top);
  if (m.irregular) card.append(el('p', 'hint', (mine ? 'Tus' : 'Sus') + ' últimos ciclos han variado; las fechas pueden moverse.'));
  if (m.prolonged) card.append(el('p', 'hint warn', 'Si el sangrado sigue: más de 8 días seguidos se considera prolongado y vale la pena comentarlo con una médica. Si ya terminó, falta anotar qué día.'));
  if (mine && m.aeSkipped) card.append(el('p', 'hint', C.plural(m.aeSkipped, 'ciclo con pastilla de emergencia no se usó', 'ciclos con pastilla de emergencia no se usaron') + ' en el cálculo: la pastilla lo mueve y no dice cómo es tu ciclo.'));
  if (mine && m.skipped && m.skipped.length) card.append(el('p', 'hint', 'Un ciclo muy corto o muy largo no se usó en el cálculo. Revisa el historial si fue un error.'));
  if (m.askTest && mine) card.append(el('p', 'hint warn', 'Tu temperatura sigue alta desde hace 18 días o más y el periodo no llega: hazte una prueba de embarazo.'));
  if (mine) {
    if (S.cycle.v7 && m.st.precise && m.mode === 'normal') card.append(preciseRow(m.today));
    const act = el('div', 'ck-act');
    if (m.bleeding) {
      const end = el('button', 'primary', 'Ya se me quitó'); end.type = 'button';
      end.onclick = () => C.busy(end, () => setEnd(m.last, m.today));
      act.append(end);
    } else if (m.last.end_date !== m.today && m.last.start_date !== m.today) {
      const start = el('button', 'primary', 'Hoy me bajó'); start.type = 'button';
      start.onclick = () => C.busy(start, () => addStart(m.today));
      act.append(start);
    } else act.append(el('p', 'hint', 'Ya quedó anotado que hoy terminó. Si fue un error, toca el día en el calendario.'));
    card.append(act, undoBar());
    const at = intimAtajos(); if (at) card.append(at); // arriba del registro diario: a la vista sin bajar
    if (S.cycle.v7) card.append(logEditor(m.today, m));
  } else {
    partnerToday(card, m);
    // Con permiso de ella, la pareja puede anotar inicio y fin (nada más).
    if (canLog(owner)) {
      const act = el('div', 'ck-act');
      if (m.bleeding || (m.last.end_date !== m.today && m.last.start_date !== m.today)) {
        const b = el('button', 'primary ghost', m.bleeding ? 'Ya se le quitó' : 'Le bajó hoy'); b.type = 'button';
        b.onclick = () => C.busy(b, () => m.bleeding ? setEnd(m.last, m.today, owner) : addStart(m.today, owner));
        act.append(b);
      }
      card.append(act, undoBar(), el('p', 'hint', 'También puedes tocar un día pasado en el calendario. ' + C.nameOf(owner) + ' ve quién anotó cada fecha.'));
    }
  }
  if (!mine) { const atajos = intimAtajos(); if (atajos) card.append(atajos); }
  return card;
}
// Botones secundarios de Intimidad dentro de la tarjeta de hoy. Llevan a su parte y abren el formulario con la fecha de hoy.
function intimAtajos() {
  const f = intimFaltan();
  if (f.rels && f.ecs) return null;
  const row = el('div', 'ck-quick'), q = el('div', 'ck-quick-row');
  row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Intimidad de hoy');
  if (!f.rels) { const b = el('button', 'primary ghost small ck-q', 'Relación hoy'); b.type = 'button'; b.onclick = () => { irA('intim'); abrirRelacion(); }; q.append(b); }
  if (!f.ecs) { const b = el('button', 'primary ghost small ck-q', 'Pastilla'); b.type = 'button'; b.onclick = () => { irA('intim'); abrirPastilla(); }; q.append(b); }
  row.append(q);
  return row;
}
function pastDay(card, m, d, owner = ME()) {
  const mine = owner === ME(), can = canLog(owner);
  card.append(el('small', 'ck-kick', d === addDays(m.today, -1) ? 'Ayer' : 'Día elegido'), el('b', 'ck-phase', niceW(d)));
  const rec = m.days.find(x => x.start_date === d), within = [...m.days].reverse().find(x => x.start_date < d && between(x.start_date, d) <= 14);
  const act = el('div', 'ck-act');
  const n = within ? between(within.start_date, d) + 1 : 0;
  if (!rec && within && (within.end_date ? d <= within.end_date : n <= m.plen)) card.append(el('p', 'ck-next', 'Día ' + n + ' del periodo que empezó el ' + nice(within.start_date) + '.'));
  if (rec) {
    card.append(el('p', 'ck-next', 'Aquí empezó un periodo.' + (rec.end_date ? ' Duró ' + C.plural(between(rec.start_date, rec.end_date) + 1, 'día', 'días') + '.' : '') + (rec.added_by && rec.added_by !== rec.user_id ? (rec.added_by === ME() ? ' Lo anotaste tú.' : ' Lo anotó ' + C.nameOf(rec.added_by) + '.') : '')));
    if ((mine || rec.added_by === ME()) && can) {
      const del = el('button', 'link danger', 'Quitar este inicio'); del.type = 'button';
      del.onclick = async () => { if (!confirm('¿Quitar el periodo que empezó el ' + nice(rec.start_date) + '?')) return; const { error } = await sb.from('cycle_days').delete().eq('id', rec.id); if (error) fail(error); else { ui.sel = ui.undo = null; C.toast('Fecha quitada', 'i-check'); C.refreshSoon(); } };
      act.append(del);
    }
  } else if (can) {
    const st = el('button', 'primary', 'Empezó este día'); st.type = 'button'; st.onclick = () => C.busy(st, () => addStart(d, owner));
    act.append(st);
    if (within) { const en = el('button', 'primary ghost', 'Terminó este día'); en.type = 'button'; en.onclick = () => C.busy(en, () => setEnd(within, d, owner)); act.append(en); }
  }
  const back = el('button', 'link', 'Volver a hoy'); back.type = 'button'; back.onclick = () => { ui.sel = null; view(); };
  act.append(back); card.append(act);
  // Relación y pastilla: las puede anotar cualquiera de los dos, con o sin permiso del ciclo.
  const ib = intimDay(d); if (ib) card.append(ib);
  if (S.cycle.v7 && mine) { if (m.st.precise && m.mode === 'normal') card.append(preciseRow(d)); card.append(logEditor(d, m)); }
  return card;
}

// Registro diario (cycle_logs). Guarda al tocar; la nota y la temperatura al salir del campo.
async function saveLog(d, patch, done) {
  const prev = logOf(d) || { moods: [], symptoms: [], help: [] };
  const row = { ...prev, ...patch, user_id: ME(), couple_id: S.me.couple_id, day: d }; delete row.updated_at;
  const before = S.cycle.logs;
  S.cycle.logs = [row, ...S.cycle.logs.filter(x => x.day !== d)];
  // Nota y temperatura se guardan al salir del campo: redibujar en ese instante se tragaba el toque que sigue.
  if (done) redrawSoon(); else view();
  const { error } = await sb.from('cycle_logs').upsert(row, { onConflict: 'user_id,day' });
  // Si no se guardó (sin red, etc.), se quita el cambio que se mostró para que no parezca guardado.
  if (error) { S.cycle.logs = before; fail(error); view(); }
  else if (done) C.toast(done, done.startsWith('¿') ? undefined : 'i-check');
}
function redrawSoon() {
  clearTimeout(ui.redraw);
  ui.redraw = setTimeout(() => {
    if (ui.down) { redrawSoon(); return; }
    const a = document.activeElement;
    if (enCiclo(a) && /INPUT|TEXTAREA/.test(a.tagName) && a.type !== 'checkbox') return;
    if (!$('v-cycle').hidden) view();
  }, 350);
}
function preciseRow(d) {
  const lg = logOf(d) || {}, row = el('div', 'ck-precise');
  const shown = lg.temp != null ? (+lg.temp).toFixed(2) : '';
  const inp = el('input'); inp.inputMode = 'decimal'; inp.enterKeyHint = 'done'; inp.autocomplete = 'off'; inp.placeholder = '36.50'; inp.value = shown; inp.setAttribute('aria-label', 'Temperatura basal en °C');
  inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
  inp.onchange = () => {
    const v = inp.value.trim().replace(',', '.');
    if (v === '') { saveLog(d, { temp: null }, 'Temperatura borrada'); return; }
    const t = Math.round(+v * 100) / 100;
    if (!(t >= 34 && t <= 39.99)) { C.toast('Escribe una temperatura entre 34 y 39.99 °C'); inp.value = shown; return; }
    saveLog(d, { temp: t }, t >= 37.5 && !logOf(d)?.temp_skip ? '¿Fiebre o mala noche? Puedes marcar "No contar hoy".' : 'Temperatura guardada');
  };
  const t = el('label', 'ck-temp'); t.append(inp, el('span', null, '°C'));
  const lh = el('div', 'seg ck-lh');
  [[0, 'LH −'], [1, 'LH +']].forEach(([v, txt]) => { const b = el('button', null, txt); b.type = 'button'; b.setAttribute('aria-pressed', String(lg.lh === v)); b.onclick = () => saveLog(d, { lh: logOf(d)?.lh === v ? null : v }); lh.append(b); });
  row.append(t, lh);
  return row;
}
function logEditor(d, m) {
  const noted = logOf(d), any = noted && (shared(noted) || noted.flow || noted.temp != null || noted.lh != null || noted.mucus);
  return details('log', (d === m.today ? '¿Cómo te sientes?' : '¿Cómo te sentiste?') + (any ? ' · anotado' : ''), box => {
    const lg = logOf(d) || { moods: [], symptoms: [], help: [] }, pn = partnerName();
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
        if (on && cur.length >= max) { C.toast('Puedes elegir hasta ' + max); return; }
        saveLog(d, { [key]: on ? [...cur, k] : cur });
      }));
      if (hint) box.append(el('p', 'hint', hint));
    };
    if (m.phase === 'menstrual' || m.days.some(x => x.start_date <= d && between(x.start_date, d) < 10)) seg('Flujo', FLOW, 'flow');
    seg('Dolor', PAIN, 'pain');
    const open = m.st.share && !lg.private;
    multi('Ánimo', MOODS, 'moods', 6, open && !m.st.share_mood ? 'Tu ánimo no se comparte.' : null);
    multi('Síntomas', SYMS, 'symptoms', 9, open && !m.st.share_symptoms ? 'Tus síntomas, dolor y flujo no se comparten.' : null);
    multi('Me ayudaría', HELP, 'help', 6, lg.private ? 'Este día es solo para ti: no se comparte.'
      : !m.st.share ? 'Si compartes, ' + pn + ' lo verá.'
      : d < addDays(m.today, -1) ? cap(pn) + ' solo ve lo de hoy y ayer.' : cap(pn) + ' verá esto para saber cómo acompañarte.');
    const note = el('textarea'); note.rows = 2; note.maxLength = 500; note.placeholder = 'Nota (opcional)'; note.value = lg.note || ''; note.setAttribute('aria-label', 'Nota del día');
    note.onchange = () => saveLog(d, { note: note.value.trim() || null }, note.value.trim() ? 'Nota guardada' : 'Nota borrada');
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
function partnerToday(card, m) {
  const t = S.cycle.ptoday;
  if (!t) { if (S.cycle.v7) card.append(el('p', 'hint', C.nameOf(m.last.user_id) + ' todavía no ha anotado cómo se siente hoy.')); return; }
  if (t.day !== m.today) card.append(el('p', 'ck-lbl', 'Lo que anotó ayer'));
  if (t.help && t.help.length) {
    const b = el('div', 'ck-help'); b.append(el('small', null, 'Le ayudaría'));
    const w = el('div', 'ck-chips'); t.help.forEach(k => w.append(el('span', 'ck-chip ro', HELP[k] || k)));
    b.append(w); card.append(b);
  }
  const read = [...(t.moods || []).map(k => MOODS[k]), ...(t.symptoms || []).map(k => SYMS[k]), PAIN[t.pain - 1] ? 'Dolor ' + PAIN[t.pain - 1].toLowerCase() : null].filter(Boolean);
  if (read.length) { const w = el('div', 'ck-chips'); read.forEach(x => w.append(el('span', 'ck-chip ro', x))); card.append(w); }
  if (t.note) card.append(el('p', 'ck-note', '“' + t.note + '”'));
}

// ---------- debajo de la tarjeta ----------
function tipsBox(title, list) { const b = el('div', 'box ck-tips'); b.append(el('b', null, title)); const ul = el('ul', 'tips'); list.forEach(t => ul.append(el('li', null, t))); b.append(ul); return b; }
const content = m => CONTENT[m.phase === 'menstrual' ? 'menstrual' : m.reason === 'paused' ? 'pausa' : m.predictable ? m.phase : 'sin_datos'] || CONTENT.sin_datos;
function ownerBelow(box, m) {
  const c = content(m);
  box.append(tipsBox('Para ti hoy', pick(c.her, 2)));
  box.append(details('why', '¿Por qué me siento así?', d => { const ul = el('ul', 'tips'); c.why.forEach(t => ul.append(el('li', null, t))); d.append(ul); }));
  // Lo que se consulta de vez en cuando: cada sección va directo en la parte Más.
  if (S.cycle.v7 && m.st.precise && m.mode === 'normal') box.append(details('chart', 'Mi temperatura', d => d.append(tempChart(m))));
  if (m.mode === 'normal') box.append(details('acc', 'Mis aciertos', d => accuracy(d, m)));
  box.append(details('hist', 'Historial (' + m.days.length + ')', d => history(d, m)));
  box.append(details('doc', 'Resumen para la médica', d => doctor(d, m)));
  box.append(importBox(false));
  box.append(details('sig', 'Cuándo consultar', signals));
  box.append(settingsBox());
}
function partnerBelow(box, m) {
  const c = content(m), t = S.cycle.ptoday, first = [];
  // Los consejos dicen "hoy": lo de ayer ya se ve arriba, pero no los dispara.
  if (t && t.day === m.today) { (t.help || []).forEach(k => HELP_TIPS[k] && first.push(HELP_TIPS[k])); if (t.pain) first.push(SYM_TIPS.dolor); (t.moods || []).concat(t.symptoms || []).forEach(k => SYM_TIPS[k] && first.push(SYM_TIPS[k])); }
  const one = el('div', 'box ck-care');
  one.append(tipsBox('Cómo acompañarla hoy', [...first.slice(0, 2), ...pick(c.him, 3 - Math.min(2, first.length))]));
  const card = (title, list, key, copy) => {
    const b = el('div', 'ck-msg'); b.append(el('b', null, title));
    const txt = el('p', 'ck-quote', pick(list, 1, ui.rot[key])[0] || ''); txt.setAttribute('aria-live', 'polite'); b.append(txt);
    const row = el('div', 'row');
    if (copy) { const cp = el('button', 'primary small', 'Copiar'); cp.type = 'button'; cp.onclick = async () => { try { await navigator.clipboard.writeText(txt.textContent); C.toast('Copiado. Pégalo en su chat', 'i-letter'); } catch { C.toast('No se pudo copiar. Mantén presionado el texto.'); } }; row.append(cp); }
    if (list.length > 1) { const nx = el('button', 'link', 'Otro'); nx.type = 'button'; nx.setAttribute('aria-label', 'Otro ' + (key === 'msg' ? 'mensaje' : 'plan')); nx.onclick = () => { ui.rot[key]++; view(); }; row.append(nx); }
    b.append(row); return b;
  };
  one.append(card('Mensaje para mandarle', c.msgs, 'msg', true), card('Plan para hoy', c.plans, 'plan', false));
  box.append(one);
  box.append(details('why', 'Por qué se puede sentir así', d => { const ul = el('ul', 'tips'); c.why.forEach(x => ul.append(el('li', null, x))); d.append(ul); }));
  box.append(details('more', 'Más ideas', d => { const ul = el('ul', 'tips'); c.him.forEach(x => ul.append(el('li', null, x))); d.append(ul); }));
  box.append(details('sig', 'Cuándo buscar ayuda', signals));
  box.append(el('p', 'hint', 'Cada persona es distinta: lo mejor siempre es preguntarle cómo se siente.'));
  if (S.cycle.settings.some(x => x.user_id === ME())) box.append(ownLink());
}
function signals(d) {
  d.append(el('p', 'ck-lbl', 'Busca atención pronto si:'));
  const a = el('ul', 'tips'); SIGNALS.pronto.forEach(t => a.append(el('li', null, t))); d.append(a);
  d.append(el('p', 'ck-lbl', 'Saca cita si:'));
  const b = el('ul', 'tips'); SIGNALS.cita.forEach(t => b.append(el('li', null, t))); d.append(b);
  const p = el('p', 'hint');
  SIGNALS.crisis.split(/(800 911 2000|911)/).forEach((t, i) => {
    if (i % 2 === 0) { p.append(t); return; }
    const a = el('a', 'ck-tel', t); a.href = 'tel:' + t.replace(/\s/g, ''); p.append(a);
  });
  d.append(p);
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
  [[hi - 0.1, 'start'], [lo + 0.1, 'start']].forEach(([v]) => { add('text', { x: 10, y: Y(v) - 3, fill: 'rgba(255,255,255,.65)', 'font-size': 10 }).textContent = v.toFixed(2) + '°'; });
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
    else if (i === 0 && m.bleeding) parts.push('en curso');
    if (prev) { const g = between(prev.start_date, x.start_date); parts.push('ciclo de ' + C.plural(g, 'día', 'días') + (g < 18 || g > 45 ? ' (no se usa)' : '')); }
    if (x.added_by && x.added_by !== x.user_id) parts.push('lo anotó ' + C.nameOf(x.added_by));
    if (parts.length) t.append(el('small', null, parts.join(' · ')));
    const del = el('button'); del.type = 'button'; del.innerHTML = C.X_ICON; del.setAttribute('aria-label', 'Borrar el periodo del ' + nice(x.start_date) + ' ' + x.start_date.slice(0, 4));
    del.onclick = async () => { if (!confirm('¿Borrar el periodo del ' + nice(x.start_date) + ' ' + x.start_date.slice(0, 4) + '?')) return; const { error } = await sb.from('cycle_days').delete().eq('id', x.id); if (error) fail(error); else { ui.undo = null; C.toast('Fecha borrada', 'i-check'); C.refreshSoon(); } };
    li.append(t, del); ul.append(li);
  });
  d.append(ul, otherDate());
}
function doctor(d, m) {
  const days = m.days.slice(-13), gaps = days.slice(1).map((x, i) => between(days[i].start_date, x.start_date));
  const lens = days.filter(x => x.end_date).map(x => between(x.start_date, x.end_date) + 1);
  const since = addDays(m.today, -90), logs = S.cycle.logs.filter(x => x.day >= since), count = {};
  logs.forEach(l => {
    (l.symptoms || []).forEach(k => { if (SYMS[k]) count[SYMS[k]] = (count[SYMS[k]] || 0) + 1; });
    const pain = PAIN[l.pain - 1];
    if (pain) { const k = 'Dolor ' + pain.toLowerCase(); count[k] = (count[k] || 0) + 1; }
    if (l.flow === 4) count['Flujo abundante'] = (count['Flujo abundante'] || 0) + 1;
  });
  const lines = ['Resumen del ciclo (' + nice(m.today) + ' ' + m.today.slice(0, 4) + ')', 'Último periodo: ' + nice(m.last.start_date) + ' ' + m.last.start_date.slice(0, 4)];
  // Los ciclos fuera de 18–45 días (olvidos o registros dobles) no entran en las cifras, como en el cálculo; se listan aparte.
  const ok = gaps.filter(g => g >= 18 && g <= 45), raros = gaps.filter(g => g < 18 || g > 45);
  if (ok.length) lines.push('Duración del ciclo (' + ok.length + '): mín ' + Math.min(...ok) + ', mediana ' + median(ok) + ', máx ' + Math.max(...ok) + ' días');
  if (raros.length) lines.push('Fuera de rango, no contados (' + raros.length + '): ' + raros.join(', ') + ' días');
  if (lens.length) lines.push('Duración del periodo: mediana ' + median(lens) + ' días');
  lines.push('Fechas de inicio: ' + days.map(x => nice(x.start_date) + ' ' + x.start_date.slice(0, 4)).join(', '));
  if (m.lut && m.lut.k) lines.push('Fase lútea (ovulación a periodo, ' + m.lut.k + ' ciclos): ~' + m.lut.len + ' días');
  const top = Object.entries(count).sort((a, b) => b[1] - a[1]);
  if (top.length) lines.push('Últimos 90 días: ' + top.map(([k, v]) => k + ' (' + C.plural(v, 'día', 'días') + ')').join(', '));
  const txt = lines.join('\n'), pre = el('pre', 'ck-pre', txt);
  const cp = el('button', 'primary ghost small', 'Copiar resumen'); cp.type = 'button';
  cp.onclick = async () => { try { await navigator.clipboard.writeText(txt); C.toast('Copiado', 'i-check'); } catch { getSelection().selectAllChildren(pre); C.toast('Quedó seleccionado: cópialo desde el menú'); } };
  d.append(el('p', 'hint', 'Se arma en tu teléfono; las notas no se incluyen.'), pre, cp);
}

// ---------- importar ----------
const GUIDE = [
  ['Escribirlas o pegarlas (lo más fácil)', ['Una fecha por línea, por ejemplo "5 al 9 de marzo" o "05/03/2026" (día/mes/año).', 'Con 3 a 6 periodos el cálculo mejora mucho.']],
  ['Salud del iPhone', ['Salud → Resumen → toca tu foto o iniciales.', '"Exportar todos los datos" y guárdalo en Archivos.', 'Elige aquí el ZIP (puede tardar). Solo se leen las fechas de periodo, en tu teléfono. Bórralo al terminar.']],
  ['Clue', ['Menú → Settings → Download my data → Request data.', 'Copia la contraseña que te muestra.', 'En el correo de Clue toca Download data (dura 72 horas).', 'Abre el ZIP con esa contraseña y elige measurements.json (si el teléfono no puede, usa una computadora).']],
  ['Flo', ['Flo → tu avatar → Help → Contact us.', 'Pide tus datos en formato JSON.', 'Cuando lleguen, elige aquí el archivo .json.']],
  ['Google Calendar (en computadora)', ['calendar.google.com → Configuración → Importar y exportar → Exportar.', 'Descomprime, pásate el .ics al teléfono y elígelo aquí.', 'Se toman los eventos que digan periodo, regla o menstruación; los dudosos salen sin marcar.']],
  ['Calendario del iPhone', ['No tiene botón de exportar: lo más sencillo es buscar tus eventos y escribir las fechas aquí.', 'Con Mac: Calendario → Archivo → Exportar.']],
  ['Otra app', ['Busca "Exportar datos". Si te da CSV, texto o .ics, elígelo; si no, escribe las fechas.']],
];
function importBox(first) {
  return details('imp', 'Importar fechas de otra app', d => {
    d.append(el('p', 'hint', 'Todo se lee en tu teléfono; solo se guardan las fechas que confirmes.'));
    const g = el('div', 'ck-guide');
    GUIDE.forEach(([t, steps]) => { const x = el('details'); x.append(el('summary', null, t)); const ol = el('ol'); steps.forEach(s => ol.append(el('li', null, s))); x.append(ol); g.append(x); });
    const ta = el('textarea'); ta.rows = 3; ta.maxLength = 20000; ta.placeholder = '5 al 9 de marzo\n2 de abril'; ta.setAttribute('aria-label', 'Fechas para importar');
    ta.value = ui.impText; ta.oninput = () => ui.impText = ta.value;
    const file = el('input'); file.type = 'file'; file.accept = '.ics,.json,.csv,.txt,.zip'; file.setAttribute('aria-label', 'Archivo para importar');
    const go = el('button', 'primary', 'Revisar fechas'); go.type = 'button';
    const out = el('div');
    go.onclick = () => C.busy(go, async () => {
      if (!ta.value.trim() && !file.files[0]) { C.toast('Escribe las fechas o elige un archivo'); return; }
      go.textContent = 'Leyendo…'; go.disabled = true;
      try {
        const I = await import('./cycle-import.js'), today = dayIn(TZ);
        let ranges = [], note = '', info = [];
        const rest = [];
        if (ta.value.trim()) ranges = ranges.concat(I.parseText(ta.value, today, rest));
        const f = file.files[0];
        if (f) {
          const name = f.name.toLowerCase();
          // Texto completo en memoria: se limita para no trabar el teléfono. El ZIP de Salud se lee por trozos.
          if (!f.size) throw new Error('Ese archivo está vacío');
          if (!name.endsWith('.zip') && f.size > 20e6) throw new Error('Ese archivo es muy grande (más de 20 MB). Exporta solo las fechas o escríbelas aquí');
          if (name.endsWith('.zip')) {
            if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador no puede abrir ZIP; escribe las fechas');
            ranges = ranges.concat([...await I.healthFromZip(f)].map(x => [x, null]));
          } else {
            const text = await f.text();
            if (name.endsWith('.ics')) { const r = I.parseICS(text, today); ranges = ranges.concat(r.ranges); info = r.info; if (r.recurring) note = 'Se omitieron los eventos que se repiten (' + r.recurring + ').'; }
            else if (name.endsWith('.json')) { let j; try { j = JSON.parse(text); } catch { throw new Error('Ese .json no se pudo leer'); } ranges = ranges.concat(I.parseJSON(j, today) || []); }
            else ranges = ranges.concat(I.parseText(text, today, rest));
          }
        }
        if (rest.length) note = (note + ' No entendí: ' + rest.slice(0, 3).map(x => '"' + x + '"').join(', ') + (rest.length > 3 ? ' y ' + (rest.length - 3) + ' más' : '') + '. Escribe día, mes y año.').trim();
        const mine = S.cycle.days.filter(x => x.user_id === ME());
        ui.imp = { rows: I.group(ranges, mine, today, info), note };
        out.replaceChildren(preview());
      } catch (e) { fail(e); }
      finally { go.textContent = 'Revisar fechas'; go.disabled = false; }
    });
    d.append(g, ta, file, go, out);
    if (ui.imp) out.append(preview());
  });
}
// La revisión (lo marcado y los avisos) sobrevive si la pantalla se redibuja.
function preview() {
  const { rows, note } = ui.imp, w = el('div', 'box');
  if (!rows.length) {
    w.append(el('p', 'hint', 'No encontré fechas. Prueba con una por línea, como "5 al 9 de marzo".'));
    if (note) w.append(el('p', 'hint warn', note));
    return w;
  }
  const FLAG = { ya: 'ya está registrado', cerca: 'muy cerca de otro', largo: 'más de 10 días', duda: 'no parece claro; márcalo si sí fue' };
  const ul = el('ul', 'list');
  const boxes = rows.map(r => {
    const li = el('li'), l = el('label', 'check'), i = el('input'); i.type = 'checkbox'; i.checked = r.on ?? !r.flag;
    l.append(i, document.createTextNode(nice(r.start_date) + ' ' + r.start_date.slice(0, 4) + (r.end_date ? ' – ' + nice(r.end_date) : '') + (r.title ? ' · ' + r.title : '') + (r.flag ? ' (' + FLAG[r.flag] + ')' : '')));
    li.append(l); ul.append(li); return i;
  });
  const save = el('button', 'primary', 'Guardar'); save.type = 'button';
  const count = () => {
    const n = boxes.filter((b, i) => (rows[i].on = b.checked)).length;
    save.textContent = n ? 'Guardar ' + C.plural(n, 'periodo', 'periodos') : 'Marca al menos una fecha'; save.disabled = !n;
  };
  boxes.forEach(b => b.onchange = count); count();
  save.onclick = () => C.busy(save, async () => {
    const pick = rows.filter((r, i) => boxes[i].checked).map(r => ({ couple_id: S.me.couple_id, user_id: ME(), start_date: r.start_date, end_date: r.end_date }));
    if (!pick.length) return;
    const { error } = await sb.from('cycle_days').upsert(pick, { onConflict: 'user_id,start_date', ignoreDuplicates: true });
    if (error) { fail(error); return; }
    ui.imp = null; ui.impText = ''; ui.open.delete('imp'); C.toast((pick.length === 1 ? '1 periodo guardado' : pick.length + ' periodos guardados'), 'i-flower'); view(); C.refreshSoon();
  });
  w.append(el('b', null, 'Revisa antes de guardar'), ul);
  if (note) w.append(el('p', 'hint warn', note));
  w.append(save);
  return w;
}

// ---------- escribir fechas ----------
function otherDate() {
  const f = el('form', 'row ck-other'), inp = el('input'); inp.type = 'date'; inp.required = true; inp.min = '2000-01-01'; inp.max = dayIn(TZ); inp.setAttribute('aria-label', 'Primer día de un periodo pasado');
  const ok = el('button', 'primary small', 'Agregar'); ok.type = 'submit';
  f.append(inp, ok);
  f.onsubmit = e => {
    e.preventDefault();
    // El campo de fecha puede dejar escribir a mano algo fuera de min/max: se revisa aquí también.
    if (!inp.value || inp.value < '2000-01-01') { C.toast('Escribe una fecha entre 2000 y hoy'); return; }
    if (inp.value > dayIn(TZ)) { C.toast('La fecha no puede ser futura'); return; }
    C.busy(ok, () => addStart(inp.value));
  };
  const w = el('div'); w.append(el('p', 'hint', 'Agregar el primer día de un periodo pasado:'), f); return w;
}
// Un solo guardado a la vez: el segundo toque rápido no manda otro insert (daba "ya está registrada").
let writing = false;
const once = f => async (...a) => { if (writing) return; writing = true; try { return await f(...a); } finally { writing = false; } };
const addStart = once(addStartRaw);
const setEnd = once(setEndRaw);
async function addStartRaw(d, owner = ME()) {
  const hers = S.cycle.days.filter(x => x.user_id === owner), near = hers.find(x => Math.abs(between(x.start_date, d)) < 15 && x.start_date !== d);
  if (near && !confirm('Ya hay un periodo que empezó el ' + nice(near.start_date) + '. ¿El del ' + nice(d) + ' es otro distinto?')) return;
  const { error } = await sb.from('cycle_days').insert({ couple_id: S.me.couple_id, user_id: owner, start_date: d });
  if (error) { fail(owner !== ME() && /row-level|42501|permission/i.test(error.message) ? new Error(C.nameOf(owner) + ' ya no tiene activado que anotes fechas') : error); return; }
  ui.sel = null; ui.month = d.slice(0, 7); C.toast('Anotado: empezó el ' + nice(d), 'i-flower');
  offerUndo('Anotado el inicio del ' + nice(d), () => sb.from('cycle_days').delete().eq('user_id', owner).eq('start_date', d));
  C.refreshSoon();
  if (owner !== ME()) C.notify('Se anotó una fecha en tu calendario 🌸', 'ciclo');
  else if (settingsOf(ME()).share && d === dayIn(TZ)) C.notify('Hay una actualización en el calendario 🌸', 'ciclo');
}
async function setEndRaw(rec, d, owner = ME()) {
  if (d < rec.start_date) { C.toast('El fin no puede ser antes del inicio'); return; }
  const before = rec.end_date || null;
  const { error } = await sb.from('cycle_days').update({ end_date: d }).eq('id', rec.id);
  if (error) { fail(error); return; }
  ui.sel = null; C.toast('Anotado: terminó el ' + nice(d), 'i-flower');
  offerUndo('Anotado el fin del ' + nice(d), () => sb.from('cycle_days').update({ end_date: before }).eq('id', rec.id));
  C.refreshSoon();
  if (owner !== ME()) C.notify('Se anotó una fecha en tu calendario 🌸', 'ciclo');
}
// Un toque equivocado en inicio o fin se puede revertir durante unos segundos.
function offerUndo(text, run) {
  const u = ui.undo = { text, run };
  setTimeout(() => { if (ui.undo === u) { ui.undo = null; $('cycleBody').querySelector('.ck-undo')?.replaceChildren(); } }, 12000);
}
function undoBar() {
  const w = el('div', 'ck-undo'), u = ui.undo;
  w.setAttribute('role', 'status');
  if (!u) return w;
  const b = el('button', 'primary ghost small', 'Deshacer'); b.type = 'button';
  b.onclick = () => C.busy(b, async () => {
    if (ui.undo !== u) return;
    const { error } = await u.run();
    if (error) { fail(error); return; }
    ui.undo = null; w.replaceChildren(); C.toast('Deshecho', 'i-check'); C.refreshSoon();
  });
  w.append(el('span', null, u.text), b);
  return w;
}

// ---------- compartir y ajustes ----------
function settingsBox() {
  return details('set', 'Compartir y ajustes', b => {
    const st = settingsOf(ME()), pn = partnerName();
    const save = async (patch, ok) => {
      const { error } = await sb.from('cycle_settings').upsert({ user_id: ME(), couple_id: S.me.couple_id, ...patch, tz: TZ });
      if (error) { fail(error); return false; }
      C.toast(ok || 'Guardado', 'i-check'); C.refreshSoon(); return true;
    };
    const toggle = (label, key, help, needs7) => {
      if (needs7 && !S.cycle.v7) return;
      const lab = el('label', 'check'), inp = el('input'); inp.type = 'checkbox'; inp.checked = !!st[key];
      inp.onchange = async () => {
        inp.disabled = true;
        const ok = await save({ [key]: inp.checked }, inp.checked ? 'Activado' : 'Desactivado');
        inp.disabled = false;
        if (!ok) { inp.checked = !inp.checked; return; }
        if (key === 'share' && inp.checked) C.notify('Te compartió algo nuevo 💗', 'ciclo');
      };
      lab.append(inp, document.createTextNode(label)); b.append(lab);
      if (help) b.append(el('p', 'hint', help));
    };
    b.append(el('p', 'ck-lbl', 'Con ' + pn));
    toggle('Compartir mi calendario', 'share', 'Verá la fase, las fechas estimadas, las pastillas del día siguiente anotadas y consejos para acompañarte. Nunca ve tu temperatura, LH ni moco.');
    if (st.share) {
      toggle('Compartir mi ánimo', 'share_mood', null, true);
      toggle('Compartir síntomas y dolor', 'share_symptoms', '"Me ayudaría" siempre le llega si compartes. Puedes marcar un día como "solo para mí".', true);
      toggle('Avisarle cuando empiecen tus días fértiles', 'notify_fertile', 'El aviso dice "Hay una fase nueva en el calendario".');
      if ('partner_log' in st) toggle('Permitir que ' + pn + ' anote cuándo te baja y cuándo se te quita', 'partner_log', 'Solo fechas de inicio y fin; nunca síntomas, notas ni temperatura. Te llega un aviso cuando anota algo, ves quién anotó cada fecha y puedes corregirla o borrarla.');
      else if (st.user_id) b.append(el('p', 'hint', 'La opción para que ' + pn + ' anote fechas todavía no está disponible; se está preparando.'));
    }
    b.append(el('p', 'ck-lbl', 'Para ti'));
    toggle('Avisarme 2 días antes', 'remind', 'El aviso dice "tu próximo ciclo", sin más detalles.');
    if (S.cycle.v7) {
      b.append(el('p', 'ck-lbl', 'Modo'));
      const seg = el('div', 'seg');
      [['normal', 'Normal'], ['hormonal', 'Hormonal'], ['paused', 'Pausa']].forEach(([v, t]) => {
        const x = el('button', null, t); x.type = 'button'; x.setAttribute('aria-pressed', String((st.mode || 'normal') === v));
        x.onclick = () => { if ((st.mode || 'normal') !== v) save({ mode: v }); }; seg.append(x);
      });
      b.append(seg, el('p', 'hint', 'Hormonal (píldora, implante, DIU hormonal…): no se calculan días fértiles. Pausa: embarazo, lactancia o lo que sea; no se guarda el motivo.'));
      toggle('Modo preciso (temperatura, LH, moco)', 'precise', PRECISE_TEXT.disclaimer, true);
      if (st.precise) b.append(el('p', 'hint', PRECISE_TEXT.temp), el('p', 'hint', PRECISE_TEXT.lh), el('p', 'hint', 'Tip: pon una alarma diaria en tu teléfono para tomarla a la misma hora.'));
    }
    const wipe = el('button', 'link danger', 'Borrar todo mi calendario'); wipe.type = 'button';
    wipe.onclick = async () => {
      if (!confirm('¿Borrar todo tu calendario? Se borran tus fechas, registros y ajustes del ciclo, las pastillas de emergencia que tomaste y tus métodos anticonceptivos. Las pastillas que tomó tu pareja se quedan, y las relaciones tampoco se borran porque son de los dos. No se puede deshacer.')) return;
      const rs = await Promise.all([
        sb.from('cycle_days').delete().eq('user_id', ME()),
        sb.from('cycle_logs').delete().eq('user_id', ME()),
        sb.from('cycle_predictions').delete().eq('user_id', ME()),
        // Pastillas de emergencia que tomaste tú (ec_doses) y tus métodos anticonceptivos (contraception): cada quien borra lo suyo.
        sb.from('ec_doses').delete().eq('taken_by', ME()),
        sb.from('contraception').delete().eq('about', ME()),
      ]);
      // Se intenta borrar todo aunque la carga haya fallado; solo se perdona la tabla que no existe.
      rs.forEach(r => { if (r.error && /does not exist|schema cache|Could not find/i.test(r.error.message || '')) r.error = null; });
      const r2 = await sb.from('cycle_settings').delete().eq('user_id', ME());
      const err = rs.find(r => r.error)?.error || r2.error;
      if (err) fail(err); else { C.toast('Calendario borrado', 'i-check'); ui.month = ui.sel = ui.imp = ui.undo = null; ui.impText = ''; ui.own = false; await load(); render(); view(); C.refreshSoon(); }
    };
    b.append(wipe);
  });
}
