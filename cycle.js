// Calendario del ciclo: ella registra sus días; la app calcula lo demás.
// Su pareja solo lo ve si ella activa "Compartir".
import { TIME_ZONE } from './config.js';

export const TABLES = ['cycle_days', 'cycle_settings'];
let C, sb, S, $, el;
const ME = () => S.user.id;
const DAY = 864e5;
const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
const toDate = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const toStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return toStr(d); };
const between = (a, b) => Math.round((toDate(b) - toDate(a)) / DAY);
const nice = s => toDate(s).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const fail = e => C.toast(C.errText(e));

export function setup(ctx) { C = ctx; ({ sb, S, $, el } = ctx); $('cycleCard').onclick = () => C.openSheet('cycle'); }

export async function load() {
  const [d, st] = await Promise.all([
    sb.from('cycle_days').select('*').eq('couple_id', S.me.couple_id).order('start_date', { ascending: false }).limit(200),
    sb.from('cycle_settings').select('*').eq('couple_id', S.me.couple_id),
  ]);
  if (d.error || st.error) { S.cycle = null; return; }
  S.cycle = { days: d.data || [], settings: st.data || [] };
}

// ---------- cálculos ----------
function model(owner) {
  const days = S.cycle.days.filter(x => x.user_id === owner).sort((a, b) => a.start_date < b.start_date ? -1 : 1);
  if (!days.length) return null;
  const gaps = [];
  for (let i = 1; i < days.length; i++) { const g = between(days[i - 1].start_date, days[i].start_date); if (g >= 20 && g <= 45) gaps.push(g); }
  const recent = gaps.slice(-6);
  const len = recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : 28;
  const lens = days.filter(x => x.end_date).map(x => between(x.start_date, x.end_date) + 1).slice(-6);
  const plen = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : 5;
  const last = days[days.length - 1], today = todayStr();
  const day = between(last.start_date, today) + 1;
  const next = addDays(last.start_date, len), ovu = addDays(next, -14);
  const fertA = addDays(ovu, -5), fertB = addDays(ovu, 1);
  const bleeding = !last.end_date && day <= Math.max(plen + 3, 8);
  const ovDay = len - 14;
  let phase;
  if (day > len) phase = 'tarde';
  else if (day <= (last.end_date ? between(last.start_date, last.end_date) + 1 : plen) || bleeding) phase = 'menstrual';
  else if (day < ovDay - 5) phase = 'folicular';
  else if (day <= ovDay + 1) phase = 'fertil';
  else if (day > len - 5) phase = 'premenstrual';
  else phase = 'lutea';
  const irregular = recent.length >= 3 && Math.max(...recent) - Math.min(...recent) > 7;
  return { days, last, len, plen, day, next, ovu, fertA, fertB, phase, bleeding, irregular, gaps: recent };
}

const PHASES = {
  menstrual: { name: 'Menstruación', color: '#ff7a9c', emoji: '🌸' },
  folicular: { name: 'Fase folicular', color: '#8fb8ff', emoji: '🌱' },
  fertil: { name: 'Días fértiles', color: '#7fe0b8', emoji: '✨' },
  lutea: { name: 'Fase lútea', color: '#c7a6ff', emoji: '🌙' },
  premenstrual: { name: 'Días antes del periodo', color: '#ffb37a', emoji: '🫖' },
  tarde: { name: 'Retraso', color: '#ffd36b', emoji: '⏳' },
};
// Consejos: para ella (cuidarse), para su pareja (acompañarla) e ideas de planes.
const TIPS = {
  menstrual: {
    her: ['Descansa más si lo necesitas; no tienes que rendir igual.', 'Agua, algo calientito y comida con hierro ayudan.', 'Movimiento suave (estirar, caminar) puede bajar los cólicos.'],
    him: ['Pregúntale cómo se siente y qué se le antoja hoy, sin suponer.', 'Una bolsa de agua caliente, un té o su antojo favorito pueden ayudar.', 'Ofrécete a encargarte de algo de la casa o de los pendientes.', 'Si tiene cólicos y ella quiere, un masaje suave en la espalda baja.'],
    plans: ['Películas con cobijas', 'Pedir su comida favorita', 'Spa en casa', 'Paseo corto y tranquilo'],
  },
  folicular: {
    her: ['Buen momento para empezar cosas nuevas o retomar ejercicio.', 'Aprovecha la energía, pero sin exigirte de más.'],
    him: ['Suele haber más energía y ánimo: buen momento para proponer planes.', 'Pregúntale qué le gustaría probar o hacer diferente.'],
    plans: ['Probar un lugar nuevo', 'Hacer ejercicio juntos', 'Planear un viaje', 'Clase o taller juntos'],
  },
  fertil: {
    her: ['Si no buscan un embarazo, estos son los días con más probabilidad: cuídense con un método seguro.', 'Muchas personas se sienten más sociables estos días.'],
    him: ['Muchas personas se sienten con más energía y ganas de convivir.', 'Buen momento para una cita especial.', 'Si no buscan un embarazo, estos son los días con más probabilidad: cuídense con un método seguro.'],
    plans: ['Cita especial', 'Salir a bailar', 'Ver a sus amigos juntos', 'Sesión de fotos'],
  },
  lutea: {
    her: ['La energía puede ir bajando; está bien ir más lento.', 'Dormir bien y comer a tus horas ayuda mucho.'],
    him: ['La energía puede ir bajando: propón planes más tranquilos.', 'Pregúntale cómo puedes apoyarla esta semana.'],
    plans: ['Cocinar juntos en casa', 'Juegos de mesa', 'Caminata al atardecer', 'Maratón de serie'],
  },
  premenstrual: {
    her: ['Puede haber cansancio, antojos o cambios de ánimo: sé amable contigo.', 'Ten a la mano lo que vas a necesitar.'],
    him: ['Pueden venir cansancio, antojos o cambios de ánimo: escúchala y no lo tomes personal.', 'Ten a la mano lo que le gusta (chocolate, té, sus snacks).', 'Si no es urgente, deja los temas pesados para otro día.', 'Un abrazo o un "¿cómo estás?" vale mucho.'],
    plans: ['Noche tranquila en casa', 'Su comida favorita', 'Masaje', 'Película que ella elija'],
  },
  tarde: {
    her: ['Los ciclos varían por estrés, viajes o cambios. Si te preocupa o se repite, consulta a tu médica.'],
    him: ['Según el cálculo hay unos días de retraso. Los ciclos varían; si a ella le preocupa, acompáñala con calma.'],
    plans: ['Algo tranquilo que ella elija'],
  },
};
const pick = (arr, n) => { const k = Math.floor(Date.now() / DAY); return arr.map((t, i) => [t, (i * 7 + k) % arr.length]).sort((a, b) => a[1] - b[1]).slice(0, n).map(x => x[0]); };

// ---------- inicio ----------
function ownerId() {
  if (!S.cycle) return null;
  const mine = S.cycle.days.some(x => x.user_id === ME()) || S.cycle.settings.some(x => x.user_id === ME());
  if (mine) return ME();
  const p = C.partner();
  return p && S.cycle.settings.some(x => x.user_id === p.user_id && x.share) ? p.user_id : null;
}
export function render() {
  const card = $('cycleCard'), owner = ownerId(), m = owner && S.cycle && model(owner);
  card.hidden = !m;
  if (m) {
    const ph = PHASES[m.phase], mine = owner === ME(), name = C.nameOf(owner);
    card.style.setProperty('--ph', ph.color);
    $('cycleKicker').textContent = mine ? 'Tu ciclo · día ' + m.day : 'Ciclo de ' + name + ' · día ' + m.day;
    $('cyclePhase').textContent = ph.emoji + ' ' + ph.name;
    $('cycleTip').textContent = pick(TIPS[m.phase][mine ? 'her' : 'him'], 1)[0];
  }
  if (!$('p-cycle').classList.contains('on')) return;
  renderSheet();
}

// ---------- hoja ----------
function strip(m) {
  const bar = el('div', 'cbar'), L = Math.max(m.len, m.day);
  const ovDay = m.len - 14;
  for (let d = 1; d <= L; d++) {
    const s = el('i');
    const ph = d > m.len ? 'tarde' : d <= m.plen ? 'menstrual' : d < ovDay - 5 ? 'folicular' : d <= ovDay + 1 ? 'fertil' : d > m.len - 5 ? 'premenstrual' : 'lutea';
    s.style.background = PHASES[ph].color;
    if (d === ovDay) s.className = 'ov';
    if (d === m.day) s.classList.add('now');
    bar.append(s);
  }
  const wrap = el('div', 'cstrip'); wrap.append(bar);
  const lg = el('div', 'clegend');
  for (const k of ['menstrual', 'folicular', 'fertil', 'lutea']) { const x = el('span'); const dot = el('i'); dot.style.background = PHASES[k].color; x.append(dot, document.createTextNode({ menstrual: 'Periodo', folicular: 'Folicular', fertil: 'Fértil', lutea: 'Lútea' }[k])); lg.append(x); }
  wrap.append(lg);
  return wrap;
}
function tipsBox(title, list) { const b = el('div', 'box'); b.append(el('b', null, title)); const ul = el('ul', 'tips'); list.forEach(t => ul.append(el('li', null, t))); b.append(ul); return b; }
function renderSheet() {
  const box = $('cycleBody'); box.replaceChildren();
  if (!S.cycle) { box.append(el('p', 'hint', 'Falta correr schema5.sql en Supabase para activar el calendario del ciclo.')); return; }
  const owner = ownerId(), p = C.partner();
  if (!owner) { intro(box, p); return; }
  const mine = owner === ME(), m = model(owner), name = C.nameOf(owner);
  if (!m) { box.append(el('p', 'q', 'Registra el primer día de tu último periodo para empezar.')); controls(box, null); settings(box); return; }
  const ph = PHASES[m.phase];
  const hero = el('div', 'chero'); hero.style.setProperty('--ph', ph.color);
  hero.append(el('small', null, (mine ? 'Tu ciclo' : 'Ciclo de ' + name) + ' · día ' + m.day + ' de ~' + m.len), el('b', null, ph.emoji + ' ' + ph.name));
  const left = between(todayStr(), m.next);
  hero.append(el('p', null, m.phase === 'tarde' ? 'El periodo tiene ' + C.plural(-left, 'día', 'días') + ' de retraso según el cálculo.'
    : m.bleeding ? (mine ? 'Cuando se te quite, márcalo abajo.' : 'Está en sus días.')
    : 'Próximo periodo en ' + C.plural(left, 'día', 'días') + ' · ' + nice(m.next)));
  box.append(hero, strip(m));
  const dates = el('ul', 'cal cdates');
  const row = (label, val, color) => { const li = el('li'); const dot = el('span', 'cdot'); dot.style.background = color; li.append(dot, el('span', 't', label), el('small', null, val)); dates.append(li); };
  const late = m.phase === 'tarde';
  row(late ? 'Se esperaba' : 'Próximo periodo', nice(m.next), PHASES.menstrual.color);
  if (!late) {
    row('Días fértiles', nice(m.fertA) + ' – ' + nice(m.fertB), PHASES.fertil.color);
    row('Ovulación (aprox.)', nice(m.ovu), PHASES.fertil.color);
  }
  row(mine ? 'Duración de tu ciclo' : 'Duración de su ciclo', '~' + m.len + ' días' + (m.gaps.length ? '' : ' (aún sin historial)'), PHASES.lutea.color);
  box.append(dates);
  if (m.irregular) box.append(el('p', 'hint', 'Los últimos ciclos han variado bastante, así que las fechas pueden moverse.'));
  if (mine) { controls(box, m); box.append(tipsBox('Para ti estos días', pick(TIPS[m.phase].her, 3))); }
  else {
    box.append(tipsBox('Cómo acompañarla hoy', pick(TIPS[m.phase].him, 3)));
    box.append(tipsBox('Planes que le pueden gustar', pick(TIPS[m.phase].plans, 3)));
    box.append(el('p', 'hint', 'Cada persona es distinta: lo mejor siempre es preguntarle cómo se siente.'));
  }
  if (mine) history(box, m);
  box.append(el('p', 'hint warn', 'Los cálculos son estimados con sus fechas. No sirven como método anticonceptivo ni sustituyen a una médica.'));
  if (mine) settings(box);
}
function intro(box, p) {
  const name = p ? p.name : 'Tu pareja';
  box.append(el('p', 'q', 'Un calendario del ciclo, privado'));
  box.append(el('p', 'hint', 'Quien tiene el periodo lo registra desde su propio teléfono; la app calcula el próximo, los días fértiles y la fase de cada día.'));
  box.append(el('p', 'hint', 'Si ' + name + ' es quien lo lleva, aquí verás su calendario y consejos para acompañarla cuando ella lo comparta contigo. No tienes que hacer nada.'));
  const b = el('button', 'primary', 'Soy yo: empezar a registrar mi ciclo'); b.type = 'button';
  b.onclick = async () => {
    const { error } = await sb.from('cycle_settings').upsert({ user_id: ME(), couple_id: S.me.couple_id, share: false, remind: true, tz: TZ });
    if (error) { fail(error); return; }
    await load(); renderSheet(); render();
  };
  box.append(b);
  box.append(el('p', 'hint', 'Solo tú puedes registrarlo. ' + name + ' lo ve únicamente si activas "Compartir", y lo puedes apagar o borrar cuando quieras.'));
}
function controls(box, m) {
  const wrap = el('div', 'cctl');
  if (m && m.bleeding) {
    const end = el('button', 'primary', 'Ya se me quitó'); end.type = 'button';
    end.onclick = () => C.busy(end, async () => {
      const { error } = await sb.from('cycle_days').update({ end_date: todayStr() }).eq('id', m.last.id);
      if (error) fail(error); else { C.toast('Guardado 🌸'); C.refreshSoon(); }
    });
    wrap.append(end);
  } else {
    const start = el('button', 'primary', 'Hoy me bajó'); start.type = 'button';
    start.onclick = () => C.busy(start, () => addStart(todayStr()));
    wrap.append(start);
  }
  const other = el('details', 'secBox'), sum = el('summary', null, 'Registrar otra fecha');
  const f = el('form', 'row'), inp = el('input'); inp.type = 'date'; inp.required = true; inp.max = todayStr(); inp.setAttribute('aria-label', 'Día que empezó');
  const ok = el('button', 'primary small', 'Guardar'); ok.type = 'submit';
  f.append(inp, ok);
  f.onsubmit = e => { e.preventDefault(); C.busy(ok, () => addStart(inp.value)); };
  other.append(sum, el('p', 'hint', 'Primer día de un periodo pasado. Mientras más fechas, mejores cálculos.'), f);
  wrap.append(other);
  box.append(wrap);
}
async function addStart(d) {
  const { error } = await sb.from('cycle_days').insert({ couple_id: S.me.couple_id, user_id: ME(), start_date: d });
  if (error) { fail(/duplicate|unique/i.test(error.message) ? new Error('Esa fecha ya está registrada') : error); return; }
  C.toast('Registrado 🌸'); C.refreshSoon();
  const st = S.cycle.settings.find(x => x.user_id === ME());
  if (st && st.share && d === todayStr()) C.notify('Hay una actualización en el calendario 🌸', 'ciclo');
}
function history(box, m) {
  const det = el('details', 'secBox'), sum = el('summary', null, 'Historial (' + m.days.length + ')'), ul = el('ul', 'list');
  const days = m.days.slice().reverse();
  days.forEach((x, i) => {
    const prev = days[i + 1], li = el('li'), t = el('div', 't', nice(x.start_date));
    const parts = [];
    if (x.end_date) parts.push(C.plural(between(x.start_date, x.end_date) + 1, 'día', 'días') + ' de periodo');
    if (prev) parts.push('ciclo de ' + between(prev.start_date, x.start_date) + ' días');
    if (parts.length) t.append(el('small', null, parts.join(' · ')));
    const del = el('button'); del.type = 'button'; del.innerHTML = C.X_ICON; del.setAttribute('aria-label', 'Borrar ' + nice(x.start_date));
    del.onclick = async () => { if (!confirm('¿Borrar esta fecha?')) return; const { error } = await sb.from('cycle_days').delete().eq('id', x.id); if (error) fail(error); else C.refreshSoon(); };
    li.append(t, del); ul.append(li);
  });
  det.append(sum, ul); box.append(det);
}
function settings(box) {
  const st = S.cycle.settings.find(x => x.user_id === ME()) || { share: false, remind: true }, p = C.partner();
  const b = el('div', 'box');
  b.append(el('b', null, 'Privacidad y avisos'));
  const toggle = (label, key, help) => {
    const lab = el('label', 'check'), inp = el('input'); inp.type = 'checkbox'; inp.checked = !!st[key];
    inp.onchange = async () => {
      const { error } = await sb.from('cycle_settings').upsert({ user_id: ME(), couple_id: S.me.couple_id, [key]: inp.checked, tz: TZ });
      if (error) { inp.checked = !inp.checked; fail(error); return; }
      C.toast(inp.checked ? 'Activado' : 'Desactivado'); C.refreshSoon();
      if (key === 'share' && inp.checked) C.notify('Te compartió algo nuevo en Más 💗', 'ciclo');
    };
    lab.append(inp, document.createTextNode(label)); b.append(lab, el('p', 'hint', help));
  };
  toggle('Compartir con ' + (p ? p.name : 'mi pareja'), 'share', 'Verá la fase, las fechas calculadas y consejos para acompañarte. Le llega un aviso discreto un día antes de tu periodo.');
  toggle('Avisarle cuando empiecen tus días fértiles', 'notify_fertile', 'Solo si compartes. El aviso dice "Hay una fase nueva en el calendario".');
  toggle('Avisarme 2 días antes', 'remind', 'El aviso dice "tu próximo ciclo", sin más detalles.');
  const wipe = el('button', 'link danger', 'Borrar todo mi calendario'); wipe.type = 'button';
  wipe.onclick = async () => {
    if (!confirm('¿Borrar todas tus fechas y ajustes del ciclo? No se puede deshacer.')) return;
    const r1 = await sb.from('cycle_days').delete().eq('user_id', ME());
    const r2 = await sb.from('cycle_settings').delete().eq('user_id', ME());
    if (r1.error || r2.error) fail(r1.error || r2.error); else { C.toast('Calendario borrado'); await load(); renderSheet(); render(); }
  };
  b.append(wipe);
  box.append(b);
}
export function opened() { renderSheet(); }
