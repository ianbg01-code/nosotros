// Corazón de Inicio: lo que tu pareja hizo en las últimas 24 horas (por si no viste los avisos).
// Se arma con lo que la app ya cargó; no guarda nada en el servidor. Lo visto se recuerda en este teléfono.
import { MOODS, PINGS } from './data.js';
import { FEATURES } from './cuidado2.js';

let C, S, $, el;
const VISTO = () => 'nos-hoy-visto-' + S.user.id;
const DIA = 864e5;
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
  const add = (key, text, rows, go) => { rows = rows.filter(nuevo); if (!rows.length) return; const t = Math.max(...rows.map(r => +new Date(r.created_at || r.updated_at))); out.push({ key, text: rows.length > 1 && !/^Cambió/.test(text) ? text + ' (' + rows.length + ')' : text, t, go }); };
  // Ánimo: solo el último; toques: uno por tipo.
  const moods = (S.activity || []).filter(a => a.kind === 'mood' && nuevo(a));
  if (moods.length) { const m = moods.reduce((x, y) => x.created_at > y.created_at ? x : y); if (MOODS[m.value]) out.push({ key: 'mood', text: 'Cambió su ánimo a ' + MOODS[m.value][0], t: +new Date(m.created_at) }); }
  for (const k of Object.keys(PINGS)) add('ping-' + k, 'Te mandó: ' + PINGS[k][1], (S.activity || []).filter(a => a.kind === 'ping' && a.value === k));
  add('answer', 'Contestó la pregunta del día', S.answers || [], { home: 'qCard' });
  add('letter', 'Te escribió una carta', S.letters || [], { view: 'memories', pane: 'letters' });
  add('photo', 'Subió fotos', (S.photos || []).filter(x => !x.private), { view: 'memories', pane: 'album' });
  add('moment', 'Agregó un momento a la historia', S.moments || [], { view: 'memories', pane: 'timeline' });
  add('plan', 'Agregó un plan', S.plans || [], { view: 'plans', pane: 'todo' });
  add('like', 'Escribió algo que le gusta de ti', S.likes || [], { open: 'likes' });
  add('expense', 'Anotó un gasto', S.expenses || [], { open: 'money' });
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
  const list = items(), visto = +localStorage.getItem(VISTO()) || 0, nuevos = list.filter(x => x.t > visto).length;
  btn.classList.toggle('on', nuevos > 0);
  btn.setAttribute('aria-label', 'Lo de hoy de ' + p.name + (nuevos ? ': ' + nuevos + ' sin ver' : ''));
  if (!$('overlay').hidden && $('p-hoy').classList.contains('on')) pintar(list);
}

function abrir() {
  const p = C.partner(); if (!p) return;
  pintar(items());
  C.openSheet('hoy', 'Hoy de ' + p.name);
  try { localStorage.setItem(VISTO(), String(Date.now())); } catch {}
  $('hoyBtn').classList.remove('on');
}

function pintar(list) {
  const p = C.partner(), box = $('hoyList'), visto = +localStorage.getItem(VISTO()) || 0;
  box.replaceChildren();
  if (!list.length) { box.append(el('p', 'hint hoyEmpty', p.name + ' aún no ha hecho nada por aquí en las últimas 24 horas.')); return; }
  for (const it of list) {
    const b = el('button', 'hoyItem' + (it.t > visto ? ' nuevo' : '')); b.type = 'button';
    b.append(el('span', 'hoyDot'), el('span', 'hoyT', it.text), el('small', null, C.ago(new Date(it.t).toISOString())));
    if (it.go) b.onclick = () => ir(it.go); else b.disabled = true;
    box.append(b);
  }
  box.append(el('p', 'hint', 'Se borra solo después de 24 horas.'));
}

function ir(g) {
  C.closeSheet();
  setTimeout(() => {
    if (g.open) { C.openSheet(g.open); return; }
    C.showView(g.view || 'home');
    if (g.pane) { const t = document.querySelector('[data-pane="' + g.pane + '"]'); if (t) t.click(); }
    if (g.home) { const c = $(g.home); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }, 350);
}
