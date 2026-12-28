// Corazón de Inicio: lo que tu pareja hizo en las últimas 24 horas (por si no viste los avisos).
// Se arma con lo que la app ya cargó; no guarda nada en el servidor. Lo visto se recuerda en este teléfono.
import { MOODS, PINGS, PING_IC } from './data.js';
import { FEATURES } from './cuidado2.js';

let C, S, $, el;
const VISTO = () => 'nos-hoy-visto-' + S.user.id;
const DIA = 864e5;
// Lo visto. Sin almacenamiento (modo privado viejo, cuota llena) no truena: el punto simplemente reaparece.
const leerVisto = () => { try { return +localStorage.getItem(VISTO()) || 0; } catch { return 0; } };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// Frases por función; las que no estén aquí dicen "Agregó algo en <título>".
const FRASE = {
  frasco: 'Puso un papelito en el frasco', voz: 'Te mandó un mensaje de voz', esto: 'Contestó en Esto o aquello',
  quiz: 'Movió algo en ¿Cuánto me conoces?', ahorro: 'Aportó a la meta de ahorro', cancion: 'Eligió la canción de la semana',
  lugares: 'Agregó un lugar por probar', recetas: 'Agregó una receta', paseos: 'Anotó un paseo', tradiciones: 'Agregó una tradición',
};

export function setup(ctx) {
  C = ctx; ({ S, $, el } = ctx);
  $('hoyBtn').onclick = () => { abrir(); };
}

function items() {
  const p = C.partner(); if (!p) return [];
  const pid = p.user_id, desde = Date.now() - DIA, out = [];
  const nuevo = r => r && r.user_id === pid && new Date(r.created_at || r.updated_at) > desde;
  // `text` es para una sola cosa; `many` (con %n) para varias. Sin `many` se agrega "(n)".
  const add = (key, text, rows, go, many) => {
    rows = rows.filter(nuevo); if (!rows.length) return;
    const n = rows.length, t = Math.max(...rows.map(r => +new Date(r.created_at || r.updated_at)));
    out.push({ key, text: n === 1 ? text : many ? many.replace('%n', n) : text + ' (' + n + ')', t, go });
  };
  // Ánimo: solo el último; toques: uno por tipo.
  const moods = (S.activity || []).filter(a => a.kind === 'mood' && nuevo(a));
  if (moods.length) { const m = moods.reduce((x, y) => x.created_at > y.created_at ? x : y); if (MOODS[m.value]) out.push({ key: 'mood', text: 'Cambió su ánimo a ' + MOODS[m.value][0], t: +new Date(m.created_at), go: { home: 'moods' } }); }
  for (const k of Object.keys(PINGS)) add('ping-' + k, 'Te mandó: ' + PINGS[k][1], (S.activity || []).filter(a => a.kind === 'ping' && a.value === k), { open: 'pings' });
  add('answer', 'Contestó la pregunta del día', S.answers || [], { home: 'qCard' }, 'Contestó %n preguntas del día');
  // Las cartas selladas y las notitas sin abrir no están en S.letters (todas son de tu pareja).
  // Lo de Privado nunca se anuncia como carta: lleva al candado.
  const abiertas = S.letters || [], ids = new Set(abiertas.map(l => l.id));
  const cartas = [...abiertas, ...(S.sealed || []).filter(l => !ids.has(l.id)).map(l => ({ ...l, user_id: pid }))];
  const cartasDe = k => cartas.filter(l => (l.kind || 'carta') === k);
  add('letter', 'Te escribió una carta', cartasDe('carta'), { view: 'memories', pane: 'letters' }, 'Te escribió %n cartas');
  add('note', 'Te dejó una notita', cartasDe('nota'), { view: 'memories', pane: 'letters' }, 'Te dejó %n notitas');
  add('private', 'Te mandó algo en Privado', cartasDe('privada'), { open: 'private' });
  add('photo', 'Subió una foto', (S.photos || []).filter(x => !x.private), { view: 'memories', pane: 'album' }, 'Subió %n fotos');
  add('moment', 'Agregó un momento a la historia', S.moments || [], { view: 'memories', pane: 'timeline' }, 'Agregó %n momentos a la historia');
  // La tabla plans también guarda compras, retos y visitas: esas no son "planes".
  const planes = S.plans || [];
  add('plan', 'Agregó un plan', planes.filter(x => !x.kind || x.kind === 'plan'), { view: 'plans', pane: 'todo' }, 'Agregó %n planes');
  add('date', 'Agregó una idea para la ruleta', planes.filter(x => x.kind === 'cita'), { view: 'plans', pane: 'todo' }, 'Agregó %n ideas para la ruleta');
  add('wish', 'Agregó un deseo', S.wishes || [], { view: 'plans', pane: 'wishes' }, 'Agregó %n deseos');
  add('like', 'Escribió algo que le gusta de ti', S.likes || [], { open: 'likes' }, 'Escribió %n cosas que le gustan de ti');
  add('expense', 'Anotó un gasto', S.expenses || [], { open: 'money' }, 'Anotó %n gastos');
  if (S.cuidado) add('checkin', 'Contestó el check-in semanal', S.cuidado.checkins || [], { open: 'checkin' });
  for (const f of FEATURES) {
    if (!f.title || !f.s) continue;
    const rows = Array.isArray(f.s) ? f.s : Object.values(f.s).filter(Array.isArray).flat();
    add('f-' + f.id, FRASE[f.id] || 'Agregó algo en ' + f.title, rows.filter(r => r && typeof r === 'object'), { open: f.id });
  }
  return out.sort((a, b) => b.t - a.t);
}

export function render() {
  const btn = $('hoyBtn'); if (!btn) return;
  const p = C.partner(); btn.hidden = !p;
  if (!p) return;
  const list = items(), visto = leerVisto(), nuevos = list.filter(x => x.t > visto).length;
  btn.classList.toggle('on', nuevos > 0);
  btn.setAttribute('aria-label', 'Lo de hoy de ' + p.name + (nuevos ? ': ' + nuevos + ' sin ver' : ''));
  // Con la hoja abierta, lo que va llegando ya se está viendo.
  if ($('overlay').classList.contains('open') && $('p-hoy').classList.contains('on')) { pintar(list); marcar(list); }
}

function abrir() {
  const p = C.partner(); if (!p) return;
  const list = items();
  pintar(list);
  C.openSheet('hoy', 'Hoy de ' + p.name);
  marcar(list);
}
// Se marca como visto hasta lo más nuevo de la lista: si el reloj del teléfono va atrasado, lo de la pareja no vuelve a salir como "sin ver".
function marcar(list) {
  const newest = (list || []).reduce((m, x) => Math.max(m, x.t), 0);
  try { localStorage.setItem(VISTO(), String(Math.max(Date.now(), newest))); } catch { /* sin almacenamiento, el punto reaparece */ }
  const p = C.partner(), btn = $('hoyBtn');
  btn.classList.remove('on');
  if (p) btn.setAttribute('aria-label', 'Lo de hoy de ' + p.name);
}

// Icono de cada aviso (las funciones de "Más" usan el suyo).
const ICONO = { mood: 'i-mood', answer: 'i-bubble', letter: 'i-letter', note: 'i-letter', private: 'i-lock', photo: 'i-photo', moment: 'i-clock', plan: 'i-plan', date: 'i-sparkle', wish: 'i-gift', like: 'i-heart', expense: 'i-wallet', checkin: 'i-checkin' };
const icono = k => k.startsWith('ping-') ? PING_IC[k.slice(5)] || 'i-hug' : k.startsWith('f-') ? (FEATURES.find(f => f.id === k.slice(2)) || {}).icon || 'i-heart' : ICONO[k] || 'i-heart';

function pintar(list) {
  const p = C.partner(), box = $('hoyList'), visto = leerVisto();
  box.replaceChildren();
  if (!list.length) { box.append(el('p', 'hint hoyEmpty', p.name + ' aún no ha hecho nada por aquí en las últimas 24 horas.')); return; }
  for (const it of list) {
    const b = el('button', 'hoyItem' + (it.t > visto ? ' nuevo' : '')); b.type = 'button';
    const ic = el('span', 'hoyIc'); ic.innerHTML = '<svg aria-hidden="true"><use href="#' + icono(it.key) + '"/></svg>';
    b.style.setProperty('--i', Math.min(box.children.length, 8));
    b.append(ic, el('span', 'hoyT', it.text), el('small', null, C.ago(new Date(it.t).toISOString())));
    if (it.go) b.onclick = () => ir(it.go); else b.disabled = true;
    box.append(b);
  }
  box.append(el('p', 'hint', 'Aquí solo se muestran las últimas 24 horas.'));
}

function ir(g) {
  C.closeSheet();
  setTimeout(() => {
    if (g.open) { C.openSheet(g.open); return; }
    C.showView(g.view || 'home');
    if (g.pane) { const t = document.querySelector('[data-pane="' + g.pane + '"]'); if (t) t.click(); }
    if (g.home) { const c = $(g.home); if (c) c.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'auto' : 'smooth' }); }
  }, 350);
}
