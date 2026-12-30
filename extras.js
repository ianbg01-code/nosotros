// Recuerdos, cartas, pregunta del día, planes, deseos, calendario y la sección privada.
import { SUPABASE_URL, SUPABASE_KEY, TIME_ZONE } from './config.js';
import { DATE_IDEAS, WHENS, dayIndex, pickQuestion } from './ideas.js';

export const TABLES = ['photos', 'moments', 'letters', 'answers', 'plans', 'wishes', 'wish_bought', 'likes'];
let C, sb, S, $, el;
const ME = () => S.user.id;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Fecha de hoy en Monterrey, como "2026-12-21".
const ymd = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const fmt = s => C.fmtDay(C.parseDay(s));
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const fmtShort = s => C.parseDay(s).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });

export function setup(ctx) {
  C = ctx; ({ sb, S, $, el } = ctx);
  bindViews(); bindMemories(); bindLetters(); bindPlans(); bindPrivate();
}

// ---------- datos ----------
export async function load() {
  const cid = S.me.couple_id, q = t => sb.from(t).select('*').eq('couple_id', cid);
  const since = ymd(new Date(Date.now() - 40 * 864e5));
  // Lugares por probar sin visitar: alimentan la ruleta de citas. Si falta la tabla, no pasa nada.
  const pendP = sb.from('todo_places').select('name').eq('couple_id', cid).is('done_on', null).limit(200).then(x => x.error ? [] : x.data || [], () => []);
  const r = await Promise.all([
    q('photos').order('taken_on', { ascending: false }).order('id', { ascending: false }).limit(600),
    q('moments').order('date'),
    q('letters').order('created_at', { ascending: false }).limit(300),
    sb.rpc('sealed_letters'),
    q('answers').gte('qday', since),
    q('plans').order('created_at'),
    q('wishes').order('created_at'),
    q('wish_bought'),
    q('likes').order('created_at', { ascending: false }),
  ]);
  const bad = r.find(x => x.error);
  S.placesPend = (await pendP).map(p => p.name);
  if (bad) {
    const m = (bad.error.code || '') + ' ' + (bad.error.message || '');
    if (/PGRST20|42P01|42883|schema cache|does not exist|Could not find/i.test(m)) { S.v2 = false; return; }
    throw bad.error;
  }
  S.v2 = true;
  [S.photos, S.moments, S.letters, S.sealed, S.answers, S.plans, S.wishes, S.bought, S.likes] = r.map(x => x.data || []);
  await signPhotos();
}

// Las fotos están en una carpeta privada: se piden enlaces temporales (7 días).
// Se guardan en el teléfono para que el navegador reutilice las fotos ya descargadas.
const WEEK = 7 * 864e5;
const tPath = p => p.replace(/\.jpg$/, '_t.jpg');
let signed = null;
const cacheKey = () => 'nosotros-fotos-' + S.user.id;
function loadCache() {
  if (signed) return;
  try { signed = new Map(Object.entries(JSON.parse(localStorage.getItem(cacheKey()) || '{}'))); } catch { signed = new Map(); }
}
function saveCache() {
  const keep = new Set(S.photos.flatMap(p => [p.path, tPath(p.path)]));
  for (const k of signed.keys()) if (!keep.has(k)) signed.delete(k);
  // Los enlaces de fotos privadas se quedan solo en memoria: nunca se guardan en el teléfono.
  const priv = new Set(S.photos.filter(p => p.private).flatMap(p => [p.path, tPath(p.path)]));
  try { localStorage.setItem(cacheKey(), JSON.stringify(Object.fromEntries([...signed].filter(([k]) => !priv.has(k))))); } catch { /* sin espacio: solo en memoria */ }
}
async function signPhotos() {
  loadCache();
  const now = Date.now(), fresh = k => { const v = signed.get(k); return v && v[1] - now > 864e5; };
  const need = S.photos.flatMap(p => [p.path, tPath(p.path)]).filter(k => !fresh(k));
  for (let i = 0; i < need.length; i += 100) {
    // Sin red no debe tumbar toda la carga: las fotos quedan sin enlace y se piden en la siguiente.
    let data;
    try { ({ data } = await sb.storage.from('fotos').createSignedUrls(need.slice(i, i + 100), WEEK / 1000)); } catch { break; }
    for (const d of data || []) if (d.signedUrl && !d.error) signed.set(d.path, [d.signedUrl, now + WEEK]);
  }
  saveCache();
}
const urlOf = k => (signed && signed.get(k) || [''])[0];
const photoUrl = p => urlOf(p.path);
const thumbUrl = p => urlOf(tPath(p.path)) || photoUrl(p);
// Las fotos privadas nunca salen en Historia ni en Juntos: por eso aquí se excluyen.
const photoById = id => S.photos.find(p => p.id === id && !p.private);

async function compress(src, max, quality) {
  const sc = Math.min(1, max / Math.max(src.width, src.height));
  const w = Math.round(src.width * sc), h = Math.round(src.height * sc);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(src, 0, 0, w, h);
  const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', quality));
  if (!blob) throw new Error('No se pudo leer la foto');
  return { blob, w, h };
}
const BADPHOTO = 'No pude leer esa foto. Prueba con otra en JPG o con una captura de pantalla.';
// Abre la foto elegida; `done` libera la memoria cuando ya se copió.
async function decodePhoto(file) {
  try { const src = await createImageBitmap(file, { imageOrientation: 'from-image' }); return { src, done: () => src.close && src.close() }; } catch { /* se intenta como imagen normal */ }
  const url = URL.createObjectURL(file), src = new Image(); src.src = url;
  try { await src.decode(); } catch { URL.revokeObjectURL(url); throw new Error(BADPHOTO); }
  return { src, done: () => URL.revokeObjectURL(url) };
}
// Si la foto se subió pero lo que la usaba no se guardó, se quita para no duplicarla al reintentar.
async function dropPhoto(ph) {
  if (!ph) return;
  try {
    const { error } = await sb.from('photos').delete().eq('id', ph.id);
    if (!error) await sb.storage.from('fotos').remove([ph.path, tPath(ph.path)]);
  } catch { /* sin conexión: queda en el álbum y se puede borrar desde ahí */ }
}
// Guarda la foto grande (1600 px) y una miniatura (480 px) para el álbum.
async function uploadPhoto(file, { caption = null, taken_on, priv = false }) {
  const { src, done } = await decodePhoto(file);
  let big, small;
  try { big = await compress(src, 1600, 0.82); small = await compress(src, 480, 0.74); }
  catch { throw new Error(BADPHOTO); } finally { done(); }
  const path = S.me.couple_id + '/' + crypto.randomUUID() + '.jpg';
  const opts = { contentType: 'image/jpeg', cacheControl: '31536000' };
  const up = await sb.storage.from('fotos').upload(path, big.blob, opts);
  if (up.error) throw new Error(/limit|exceed|size/i.test(up.error.message) ? 'La foto es muy pesada' : up.error.message);
  const up2 = await sb.storage.from('fotos').upload(tPath(path), small.blob, opts);
  const { data, error } = await sb.from('photos').insert({ couple_id: S.me.couple_id, user_id: ME(), path, caption, taken_on, private: priv, width: big.w, height: big.h }).select().single();
  if (error) { await sb.storage.from('fotos').remove([path, tPath(path)]); throw error; }
  // Si la miniatura no se guardó, la foto grande hace de respaldo (la app ya cae a ella al mostrar el álbum).
  if (up2.error) {
    const again = await sb.storage.from('fotos').upload(tPath(path), big.blob, opts);
    if (again.error) console.warn('miniatura', again.error.message);
    setTimeout(() => C.toast('Miniatura en respaldo: usamos la foto grande', 'i-photo'), 2800);
  }
  return data;
}
function bindPick(inputId, prevId, textId, label) {
  const inp = $(inputId), prev = $(prevId), txt = $(textId);
  // Una foto que el navegador no puede mostrar (p. ej. HEIC en Android) avisa desde que se elige.
  prev.onerror = () => { if (!prev.getAttribute('src')) return; prev.hidden = true; txt.textContent = 'Elegir otra foto'; C.toast(BADPHOTO); };
  inp.onchange = () => {
    const f = inp.files && inp.files[0];
    if (prev.src) URL.revokeObjectURL(prev.src);
    if (f) { prev.src = URL.createObjectURL(f); prev.hidden = false; txt.textContent = 'Cambiar foto'; }
    else { prev.removeAttribute('src'); prev.hidden = true; txt.textContent = label; }
  };
  return () => { inp.value = ''; inp.onchange(); };
}
function thumb(p, onClick) {
  const b = el('button', 'thumb'); b.type = 'button';
  const img = el('img'); img.loading = 'lazy'; img.decoding = 'async'; img.alt = p.caption || 'Foto del ' + fmt(p.taken_on);
  img.src = thumbUrl(p); if (p.width) { img.width = p.width; img.height = p.height; }
  b.append(img); b.onclick = onClick || (() => openPhoto(p));
  return b;
}
function emptyState(text, btnText, onClick) {
  const d = el('div', 'empty glass'); d.append(el('p', null, text));
  if (btnText) { const b = el('button', 'primary', btnText); b.type = 'button'; b.onclick = onClick; d.append(b); }
  return d;
}
const sendSoft = (body, tag) => C.notify(body, tag);
// Los errores de red y del servidor llegan en inglés: se dicen en cristiano.
function human(e) {
  const m = C.errText(e), raw = m + ' ' + ((e && e.message) || '');
  if (/failed to fetch|load failed|networkerror|network request|network error/i.test(raw)) return 'Sin conexión. Revisa tu internet e inténtalo otra vez.';
  if (/jwt|token is expired/i.test(raw)) return 'Tu sesión venció. Cierra la app y vuelve a entrar.';
  if (/row-level security|permission denied|violates|duplicate key/i.test(raw)) return 'No se pudo guardar. Inténtalo otra vez.';
  return m;
}
const fail = e => C.toast(human(e));
const sending = btn => btn.getAttribute('aria-busy') === 'true';
// Botón ocupado con un texto que diga qué está pasando (las fotos tardan).
async function busyText(btn, text, fn) {
  const before = btn.textContent; btn.textContent = text;
  try { return await C.busy(btn, fn); } finally { btn.textContent = before; }
}

// ---------- vistas ----------
const entra = (n, c) => { n.classList.remove(c); void n.offsetWidth; n.classList.add(c); clearTimeout(n['t_' + c]); n['t_' + c] = setTimeout(() => n.classList.remove(c), 800); };
let view = 'home';
const scrolls = {};
export function showView(v) {
  if (v === view) { window.scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' }); return; }
  scrolls[view] = window.scrollY;
  if (view === 'memories' && v !== 'memories') lockPrivate();
  view = v;
  if (v === 'memories' && !$('letterBadge').hidden) selectPane('memSeg', 'letters');
  document.querySelectorAll('.view').forEach(x => { x.hidden = x.id !== 'v-' + v; });
  // aria-current="page" solo en la pestaña activa; toggleAttribute dejaba aria-current="" (no se anuncia).
  document.querySelectorAll('#tabbar button').forEach(b => b.dataset.view === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  window.scrollTo(0, scrolls[v] || 0);
  entra($('v-' + v), 'enter');
  placePill();
}
// La pastilla de la barra se desliza hasta la pestaña activa.
export function placePill() {
  const b = document.querySelector('#tabbar button[aria-current]'), pill = $('tabPill');
  if (!b || $('tabbar').hidden) return;
  pill.style.width = b.offsetWidth + 'px';
  pill.style.transform = 'translateX(' + b.offsetLeft + 'px)';
}
addEventListener('resize', () => placePill());
function selectPane(id, pane) {
  const b = $(id).querySelector('[data-pane="' + pane + '"]'); if (b) b.dispatchEvent(new Event('click'));
}
function seg(id) {
  const box = $(id);
  box.querySelectorAll('button').forEach(b => b.addEventListener('click', e => {
    // Privado pide el PIN antes de mostrarse.
    if (b.dataset.pane === 'private' && !unlocked) { if (e.isTrusted) openPrivate(); return; }
    box.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b));
    const scope = box.parentElement;
    scope.querySelectorAll(':scope > .pane').forEach(p => {
      const on = p.id === 'pane-' + b.dataset.pane;
      if (on && p.hidden) entra(p, 'enter');
      p.hidden = !on;
    });
    if (b.dataset.pane === 'private') openPrivateMsgs();
    if (b.dataset.pane === 'private' || b.dataset.pane === 'pmsgs') toLastPriv();
  }));
}
function bindViews() { ['memSeg', 'planSeg', 'privSeg'].forEach(seg); }

export function render() {
  const ok = S.v2;
  renderedDay = ymd();
  $('qCard').hidden = !ok;
  document.querySelectorAll('.v2note').forEach(n => n.remove());
  if (!ok) {
    for (const v of ['v-memories', 'v-plans']) {
      const n = el('p', 'v2note glass', 'Falta un paso: correr schema2.sql en Supabase para activar esta sección.');
      $(v).querySelector('.top').after(n);
    }
    $('yearAgo').hidden = true; $('likeCard').hidden = true;
    return;
  }
  renderQuestion(); renderYearAgo(); renderLike(); renderPortada();
  renderAlbum(); renderTimeline(); renderLetters(); renderPlans(); renderDates(); renderWishes(); renderLikes();
  renderCalendar(); renderPrivate(); renderLockSettings();
  // Después de recargar (no solo al abrir) para que la notita salga al volver a la app.
  if (!document.hidden) showSurprises();
}
let renderedDay = '';
// Con la app abierta al pasar la medianoche, la pregunta, las fechas y "hace un año" se ponen al día.
setInterval(() => { if (renderedDay && S.me && !document.hidden && ymd() !== renderedDay) render(); }, 60000);

export function afterBoot() { if (S.v2) showSurprises(); }
export function sheetClosed() {
  if (momFoto) { momFoto = null; resetMomPick(); $('momTitle').value = ''; $('momDate').value = ''; } if (pinMode && !unlocked) { pinMode = null; resetPin = false; } }
// Tras crear o cambiar el PIN desde Ajustes, Privado queda cerrado (no se abre solo).
function relockPin() { unlocked = false; renderPrivate(); C.toast('PIN guardado', 'i-lock'); }
let resetPin = false;

// ---------- pregunta del día ----------
let qKey = '', qWasOpen = false, pastOpen = false;
const seenKey = () => 'nosotros-preg-vista-' + S.user.id;
const ansBox = (who, text, cls) => { const a = el('div', 'ans ' + (cls || '')); a.append(el('small', null, who), el('p', null, text)); return a; };
// Las respuestas de días anteriores (la de tu pareja solo llega de los días que tú contestaste).
function pastAnswers(d) {
  const days = [...new Set(S.answers.filter(a => a.qday < d).map(a => a.qday))].sort().reverse().slice(0, 14);
  if (!days.length) return null;
  const ayer = ymd(new Date(Date.now() - 864e5)), p = C.partner();
  const nueva = S.answers.some(a => a.user_id !== ME() && a.qday === ayer) && localStorage.getItem(seenKey()) !== ayer;
  const det = el('details', 'qPast' + (nueva ? ' nueva' : '')), sum = el('summary', null, nueva ? (p ? p.name : 'Tu pareja') + ' respondió la de ayer' : 'Respuestas anteriores');
  det.open = pastOpen; det.append(sum);
  det.ontoggle = () => {
    pastOpen = det.open; if (!det.open) return;
    try { localStorage.setItem(seenKey(), ayer); } catch { /* sin almacenamiento, el aviso reaparece */ }
  };
  for (const day of days) {
    const box = el('div', 'qDay');
    box.append(el('small', null, day === ayer ? 'Ayer' : fmt(day)), el('b', null, pickQuestion(day)));
    for (const a of S.answers.filter(a => a.qday === day).sort((a, b) => (b.user_id === ME()) - (a.user_id === ME())))
      box.append(ansBox(a.user_id === ME() ? 'Tú' : C.nameOf(a.user_id), a.answer, a.user_id === ME() ? '' : 'them'));
    det.append(box);
  }
  return det;
}
function renderQuestion() {
  const d = ymd(), q = pickQuestion(d);
  const old = $('qBody').querySelector('textarea'), draft = old ? old.value : '';
  // Si cambió el día con algo a medio escribir, se queda el formulario de ayer hasta que lo mande.
  if (draft.trim() && old.dataset.day !== d) return;
  const mine = S.answers.find(a => a.user_id === ME() && a.qday === d);
  const theirs = S.answers.find(a => a.user_id !== ME() && a.qday === d);
  const p = C.partner();
  const key = [d, mine && mine.answer, theirs && theirs.answer, p && p.name, S.answers.map(a => a.user_id + a.qday + a.answer).sort().join()].join('|');
  if (key === qKey) return; qKey = key;
  const reveal = qWasOpen && mine; qWasOpen = !mine || !theirs;
  $('qText').textContent = q;
  const body = $('qBody'); body.replaceChildren();
  const past = pastAnswers(d);
  if (!mine) {
    const f = el('form', 'qForm'), ta = el('textarea'); ta.maxLength = 500; ta.rows = 1; ta.required = true;
    ta.placeholder = 'Tu respuesta'; ta.setAttribute('aria-label', 'Tu respuesta'); ta.dataset.day = d; ta.value = draft;
    const b = el('button', 'primary', 'Responder'); b.type = 'submit';
    f.append(ta, b, el('p', 'hint', p ? 'Verás lo que respondió ' + p.name + ' cuando contestes tú.' : 'Cuando tu pareja se una, verán sus respuestas.'));
    f.onsubmit = async e => {
      e.preventDefault();
      const answer = ta.value.trim(); if (!answer) { C.toast('Escribe tu respuesta'); return; }
      if (sending(b)) return;
      const { error } = await C.busy(b, () => sb.from('answers').insert({ couple_id: S.me.couple_id, user_id: ME(), qday: d, answer }));
      if (error && error.code !== '23505') { fail(error); return; }
      ta.value = ''; qKey = '';
      if (error) { C.toast('Ya habías contestado esa pregunta'); C.refreshSoon(); return; }
      C.toast(d === ymd() ? 'Respuesta guardada' : 'Guardada en la pregunta de ayer', 'i-chat'); C.refreshSoon(); sendSoft('Respondió la pregunta del día 💬', 'pregunta');
    };
    body.append(f); if (past) body.append(past); return;
  }
  // Ya respondieron los dos: la tarjeta se pliega a una línea para no ocupar Inicio (se abre al instante en que se revela).
  $('qCard').classList.toggle('qListo', !!theirs && !reveal);
  if (theirs && !reveal) {
    const det = el('details', 'qDone'), sum = el('summary', null, 'Los dos respondieron · ver respuestas');
    det.append(sum, ansBox('Tú', mine.answer), ansBox(C.nameOf(theirs.user_id), theirs.answer, 'them'));
    if (past) det.append(past);
    body.append(det); return;
  }
  body.append(ansBox('Tú', mine.answer));
  if (theirs) body.append(ansBox(C.nameOf(theirs.user_id), theirs.answer, 'them' + (reveal ? ' reveal' : '')));
  else body.append(ansBox(p ? p.name : 'Tu pareja', p ? 'Aún no responde. Cuando lo haga, aparece aquí.' : 'Aún no se une.', 'wait'));
  if (past) body.append(past);
}

// ---------- hace un año ----------
function renderYearAgo() {
  const d = ymd(), md = d.slice(5), yr = +d.slice(0, 4);
  const photos = S.photos.filter(p => !p.private && p.taken_on.slice(5) === md && +p.taken_on.slice(0, 4) < yr);
  const moms = S.moments.filter(m => m.date.slice(5) === md && +m.date.slice(0, 4) < yr);
  const card = $('yearAgo');
  card.hidden = !photos.length && !moms.length;
  if (card.hidden) return;
  const years = [...photos.map(p => p.taken_on), ...moms.map(m => m.date)].map(s => yr - +s.slice(0, 4));
  const n = Math.min(...years), varios = new Set(years).size > 1;
  $('yearAgoTitle').textContent = varios ? 'Un día como hoy, otros años' : n === 1 ? 'Hace un año, un día como hoy' : 'Hace ' + n + ' años, un día como hoy';
  const body = $('yearAgoBody'); body.replaceChildren();
  for (const m of moms) body.append(el('p', 'q', varios ? m.title + ' (' + m.date.slice(0, 4) + ')' : m.title));
  if (photos.length) { const strip = el('div', 'strip'); photos.slice(0, 12).forEach(p => strip.append(thumb(p))); body.append(strip); }
}

// ---------- lo que le gusta de ti (en el inicio) ----------
function renderLike() {
  const p = C.partner(), list = p ? S.likes.filter(l => l.user_id === p.user_id) : [];
  $('likeCard').hidden = !list.length;
  if (!list.length) return;
  $('likeWho').textContent = 'A ' + p.name + ' le gusta de ti';
  $('likeText').textContent = list[dayIndex(ymd()) % list.length].text;
}

// ---------- recuerdos ----------
let photoPriv = false, resetPhotoPick, resetMomPick, momFoto = null; // momFoto: foto del álbum que se cuelga en la Historia
// Al cambiar entre foto privada y del álbum se suelta la foto elegida, para que no termine en el lugar equivocado.
const photoMode = priv => { if (photoPriv !== priv && resetPhotoPick) { resetPhotoPick(); $('photoCap').value = ''; } photoPriv = priv; };
// ---------- portada: una foto de ustedes a pantalla completa arriba de Inicio ----------
// Se elige en el visor ("Usar de portada"); se guarda solo en este teléfono. Sin elección: la foto más reciente.
// Nunca una foto privada.
const portadaKey = () => 'nos-portada-' + (S.me && S.me.couple_id);
function portadaFoto() {
  let pick = ''; try { pick = localStorage.getItem(portadaKey()) || ''; } catch { /* sin almacenamiento */ }
  if (pick === 'ninguna') return null;
  const pub = S.photos.filter(p => !p.private);
  return pub.find(p => p.id === pick) || pub.slice().sort((a, b) => (b.taken_on || '').localeCompare(a.taken_on || '') || (b.created_at || '').localeCompare(a.created_at || ''))[0] || null;
}
function renderPortada() {
  const box = $('portada'), img = $('portadaImg'), p = portadaFoto(), url = p ? photoUrl(p) : '';
  box.hidden = !url; $('v-home').classList.toggle('conPortada', !!url);
  if (!url) { img.removeAttribute('src'); img.classList.remove('lista'); return; }
  if (img.dataset.id === p.id && img.getAttribute('src')) return;
  img.classList.remove('lista'); img.dataset.id = p.id;
  img.onload = () => img.classList.add('lista');
  img.onerror = () => { box.hidden = true; $('v-home').classList.remove('conPortada'); };
  img.src = url;
}
function coverLabel(p) {
  // "Colgar en la Historia": solo fotos del álbum que todavía no son un momento.
  $('viewHang').hidden = !!p.private || S.moments.some(m => m.photo_id === p.id);
  const actual = portadaFoto();
  $('viewCover').hidden = !!p.private;
  $('viewCover').textContent = actual && actual.id === p.id ? 'Quitar de la portada' : 'Usar de portada en Inicio';
}
function bindCover() {
  $('viewHang').onclick = () => {
    const p = viewing; if (!p || p.private) return;
    momFoto = p;
    $('momTitle').value = p.caption || ''; $('momDate').value = p.taken_on || ''; $('momNote').value = '';
    const prev = $('momPrev'); prev.src = photoUrl(p); prev.hidden = false; $('momPickText').textContent = 'Foto del álbum';
    C.openSheet('moment', 'Colgar en la Historia');
    if (!p.caption) setTimeout(() => $('momTitle').focus(), 350);
  };
  $('viewCover').onclick = () => {
    const p = viewing; if (!p || p.private) return;
    const actual = portadaFoto(), quitar = actual && actual.id === p.id;
    try { localStorage.setItem(portadaKey(), quitar ? 'ninguna' : p.id); } catch { /* sin almacenamiento */ }
    renderPortada(); coverLabel(p);
    C.toast(quitar ? 'Inicio queda sin portada' : 'Lista: ahora es la portada de Inicio', 'i-photo');
  };
}
// Las fotos del tendedero se mecen según qué tan rápido se desliza y luego se asientan (resorte).
function bindTend() {
  const box = $('tend'), ol = $('timeline');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let ang = 0, vel = 0, lastX = box.scrollLeft, lastT = performance.now(), raf = 0;
  const paso = () => {
    // resorte: rigidez 120, amortiguación 9 (rebota un par de veces y se queda quieto)
    const dt = 1 / 60, a = -120 * ang - 9 * vel;
    vel += a * dt; ang = Math.max(-10, Math.min(10, ang + vel * dt)); // nunca más de 10°
    ol.style.setProperty('--mece', ang.toFixed(2) + 'deg');
    if (Math.abs(ang) < 0.05 && Math.abs(vel) < 0.05) { ol.style.setProperty('--mece', '0deg'); raf = 0; return; }
    raf = requestAnimationFrame(paso);
  };
  const empuja = v => { vel += v; if (!raf) raf = requestAnimationFrame(paso); };
  box.addEventListener('scroll', () => {
    const now = performance.now(), dx = box.scrollLeft - lastX, dt = Math.max(8, now - lastT);
    lastX = box.scrollLeft; lastT = now;
    // al deslizar hacia la derecha, lo colgado se queda atrás (gira al lado contrario)
    empuja(Math.max(-60, Math.min(60, -dx / dt * 14)));
  }, { passive: true });
  // La primera vez que se ve la Historia, el tendedero saluda con un vaivén.
  new IntersectionObserver((es, io) => { if (es.some(e => e.isIntersecting) && ol.children.length) { io.disconnect(); setTimeout(() => empuja(-70), 250); } }).observe(box);
}
function bindMemories() {
  bindCover(); bindTend();
  $('memAdd').onclick = () => {
    if (!$('pane-letters').hidden) { if (!C.partner()) { C.toast('Primero conecta a tu pareja'); return; } C.openSheet('write'); return; }
    if (!$('pane-private').hidden) { photoMode(true); C.openSheet('photoAdd', 'Foto privada'); return; }
    C.openSheet('memAdd');
  };
  resetPhotoPick = bindPick('photoFile', 'photoPrev', 'photoPickText', 'Elegir foto');
  resetMomPick = bindPick('momFile', 'momPrev', 'momPickText', 'Agregar foto (opcional)');
  document.querySelectorAll('[data-open="photoAdd"]').forEach(b => b.addEventListener('click', () => photoMode(false), true));
  // Un recuerdo ya pasó: no se le puede poner fecha futura.
  const prepPhoto = new MutationObserver(() => {
    for (const [panel, date] of [['p-photoAdd', 'photoDate'], ['p-moment', 'momDate']]) {
      if (!$(panel).classList.contains('on')) continue;
      $(date).max = ymd(); if (!$(date).value) $(date).value = ymd();
    }
    if ($('p-write').classList.contains('on')) $('wDate').min = ymd();
  });
  for (const id of ['p-photoAdd', 'p-moment', 'p-write']) prepPhoto.observe($(id), { attributes: true });
  $('photoForm').onsubmit = async e => {
    e.preventDefault();
    const f = $('photoFile').files[0]; if (!f) { C.toast('Elige una foto primero'); return; }
    if (sending($('photoSave'))) return;
    try {
      await busyText($('photoSave'), 'Subiendo…', () => uploadPhoto(f, { caption: $('photoCap').value.trim() || null, taken_on: $('photoDate').value, priv: photoPriv }));
    } catch (err) { fail(err); return; }
    $('photoCap').value = ''; $('photoDate').value = ''; resetPhotoPick();
    C.closeSheet(); C.toast(photoPriv ? 'Guardada en Privado' : 'Foto guardada', photoPriv ? 'i-lock' : 'i-photo'); C.refreshSoon();
    sendSoft(photoPriv ? 'Te mandó algo 💌' : 'Subió una foto nueva 📷', photoPriv ? 'privado' : 'foto');
  };
  $('momentForm').onsubmit = async e => {
    e.preventDefault();
    const btn = $('momentForm').querySelector('button[type=submit]');
    if (sending(btn)) return;
    try {
      await busyText(btn, 'Guardando…', async () => {
        const f = $('momFile').files[0], date = $('momDate').value, title = $('momTitle').value.trim();
        if (!title) throw new Error('Ponle un título al momento');
        if (!date) throw new Error('Elige la fecha del momento');
        const ph = f ? await uploadPhoto(f, { caption: title, taken_on: date }) : null;
        const photo_id = ph ? ph.id : momFoto ? momFoto.id : null;
        const { error } = await sb.from('moments').insert({ couple_id: S.me.couple_id, user_id: ME(), title, date, note: $('momNote').value.trim() || null, photo_id });
        if (error) { await dropPhoto(ph); throw error; }
      });
    } catch (err) { fail(err); return; }
    const colgada = !!momFoto; momFoto = null;
    $('momTitle').value = ''; $('momNote').value = ''; $('momDate').value = ''; resetMomPick();
    C.closeSheet(); C.toast(colgada ? 'Colgada en la Historia' : 'Momento guardado', 'i-heart'); C.refreshSoon();
  };
}
function renderAlbum() {
  const box = $('album'), list = S.photos.filter(p => !p.private);
  box.replaceChildren();
  box.classList.toggle('none', !list.length);
  if (!list.length) { box.append(emptyState('Aquí vivirán sus fotos. Solo ustedes dos pueden verlas.', 'Subir la primera', () => { photoMode(false); C.openSheet('photoAdd'); })); return; }
  // Un mosaico por mes: 1 foto ocupa todo el ancho, 2 van a la mitad, 3 o más con la primera grande.
  const groups = [];
  for (const p of list) {
    const m = C.parseDay(p.taken_on).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    if (!groups.length || groups[groups.length - 1].m !== m) groups.push({ m, ps: [] });
    groups[groups.length - 1].ps.push(p);
  }
  for (const g of groups) {
    const h = el('h3', 'month'); h.append(document.createTextNode(cap(g.m)), el('small', null, C.plural(g.ps.length, 'foto', 'fotos'))); box.append(h);
    const sec = el('div', 'mosaic n' + Math.min(g.ps.length, 3)); g.ps.forEach(p => sec.append(thumb(p))); box.append(sec);
  }
}
let viewing = null;
function openPhoto(p) {
  viewing = p;
  const img = $('viewImg'); img.src = photoUrl(p); img.alt = p.caption || 'Foto del ' + fmt(p.taken_on);
  if (p.width) { img.width = p.width; img.height = p.height; }
  $('viewCap').textContent = p.caption || '';
  $('viewMeta').textContent = fmt(p.taken_on) + (p.user_id === ME() ? ' · la subiste tú' : ' · la subió ' + C.nameOf(p.user_id));
  $('viewDel').hidden = p.user_id !== ME();
  coverLabel(p);
  $('p-photo').dataset.priv = p.private ? '1' : ''; C.openSheet('photo', p.private ? 'Foto privada' : 'Foto');
}
function bindDel() {
  $('viewDel').onclick = async () => {
    const p = viewing; if (!p || sending($('viewDel'))) return;
    const usada = S.moments.some(m => m.photo_id === p.id) || S.plans.some(x => x.photo_id === p.id);
    if (!confirm('¿Borrar esta foto para los dos?' + (usada ? ' También se quitará de la Historia.' : ''))) return;
    const { error } = await C.busy($('viewDel'), () => sb.from('photos').delete().eq('id', p.id));
    if (error) { fail(error); return; }
    await sb.storage.from('fotos').remove([p.path, tPath(p.path)]);
    C.closeSheet(); C.toast('Foto borrada'); C.refreshSoon();
  };
}
function renderTimeline() {
  const ol = $('timeline'); ol.replaceChildren();
  const items = S.moments.map(m => ({ date: m.date, title: m.title, note: m.note, photo: m.photo_id && photoById(m.photo_id), id: m.id }));
  if (S.couple && S.couple.start_date) items.push({ date: S.couple.start_date, title: 'Empezamos', start: true });
  for (const p of S.plans) if (p.done_on && (!p.kind || p.kind === 'plan' || p.kind === 'cita')) items.push({ date: p.done_on, title: p.title, note: 'De su lista de cosas por hacer', photo: p.photo_id && photoById(p.photo_id), plan: true });
  items.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (b.start ? 1 : 0) - (a.start ? 1 : 0));
  // Tendedero: cada momento cuelga de una pinza, de izquierda (lo más antiguo) a derecha.
  // Con foto es una polaroid; sin foto, una notita de papel. Cada año es un letrero colgado.
  let year = '', n = 0;
  for (const it of items) {
    const y = it.date.slice(0, 4);
    if (y !== year) { year = y; const t = el('li', 'colgAno'); t.append(el('span', 'pinza'), el('b', null, y)); t.setAttribute('aria-label', 'Año ' + y); ol.append(t); }
    const foto = it.photo && !it.photo.private;
    const li = el('li', 'colg ' + (foto ? 'polar' : 'nota') + (it.start ? ' start' : ''));
    li.style.setProperty('--giro', ([-3, 2, -1.5, 3, -2.5, 1.5][n % 6]) + 'deg');
    li.style.setProperty('--k', String([1, 0.75, 1.2, 0.85, 1.1, 0.9][n++ % 6]));
    // Frente: la foto (o la notita) con fecha y título. Al tocarla se voltea.
    const card = el('div', 'colgCard'), frente = el('button', 'colgFrente'), reverso = el('div', 'colgReverso');
    frente.type = 'button'; frente.setAttribute('aria-expanded', 'false');
    frente.setAttribute('aria-label', it.title + ', ' + fmt(it.date) + '. Voltear');
    if (foto) { const img = el('img'); img.loading = 'lazy'; img.decoding = 'async'; img.alt = ''; img.src = thumbUrl(it.photo); frente.append(img); }
    frente.append(el('small', null, fmtShort(it.date)), el('b', null, it.title));
    // Reverso: la nota, cuánto tiempo pasó y las acciones.
    const desde = S.couple && S.couple.start_date && !it.start ? Math.round((C.parseDay(it.date) - C.parseDay(S.couple.start_date)) / 864e5) : null;
    reverso.append(el('b', null, it.title));
    reverso.append(el('p', null, it.note || (it.start ? 'Aquí empezó todo.' : 'Sin nota.')));
    reverso.append(el('small', null, fmt(it.date) + (desde > 0 ? ' · ' + C.plural(desde, 'día', 'días') + ' después de empezar' : '')));
    const acc = el('div', 'colgAcc');
    if (foto) { const ver = el('button', 'link', 'Ver foto'); ver.type = 'button'; ver.onclick = () => openPhoto(it.photo); acc.append(ver); }
    if (it.id) {
      const x = el('button', 'link danger', 'Borrar'); x.type = 'button'; x.setAttribute('aria-label', 'Borrar ' + it.title);
      x.onclick = async () => { if (!confirm('¿Borrar "' + it.title + '" de la Historia?' + (it.photo ? ' La foto se queda en el álbum.' : ''))) return; const { error } = await sb.from('moments').delete().eq('id', it.id); if (error) fail(error); else { C.toast('Momento borrado'); C.refreshSoon(); } };
      acc.append(x);
    }
    const volver = el('button', 'link', 'Voltear'); volver.type = 'button'; acc.append(volver);
    reverso.append(acc); reverso.inert = true;
    const voltear = () => {
      const v = !li.classList.contains('vuelta');
      li.classList.toggle('vuelta', v); frente.setAttribute('aria-expanded', String(v));
      reverso.inert = !v; frente.inert = v; (v ? volver : frente).focus({ preventScroll: true });
    };
    frente.onclick = voltear; volver.onclick = voltear;
    card.append(frente, reverso);
    li.append(el('span', 'pinza'));
    li.append(card); ol.append(li);
  }
  $('tendHint').hidden = items.length < 3;
  const pane = $('pane-timeline');
  pane.querySelector('.tlEmpty')?.remove();
  if (items.length < 2) { const d = emptyState('Agreguen momentos: su primer beso, un viaje, el día que conocieron a la familia…', 'Agregar momento', () => C.openSheet('moment')); d.classList.add('tlEmpty'); pane.append(d); }
}

// ---------- cartas ----------
let writeKind = 'fecha', reading = null;
function bindLetters() {
  bindDel();
  for (const w of WHENS) { const o = el('option', null, w); o.value = w; $('wWhen').append(o); }
  const hints = { fecha: 'Queda sellada hasta el día que elijas. Le llega un aviso ese día.', cuando: 'La puede abrir cuando la necesite.', nota: 'Le aparece de sorpresa la próxima vez que abra la app.' };
  const setKind = k => {
    writeKind = k;
    document.querySelectorAll('#writeSeg button').forEach(b => b.setAttribute('aria-selected', b.dataset.kind === k));
    $('wDateBox').hidden = k !== 'fecha'; $('wWhenBox').hidden = k !== 'cuando'; $('wTitleBox').hidden = k === 'nota';
    $('wDate').required = k === 'fecha'; $('writeHint').textContent = hints[k];
    $('writeForm').querySelector('button[type=submit]').textContent = k === 'nota' ? 'Esconder notita' : 'Enviar carta';
  };
  document.querySelectorAll('#writeSeg button').forEach(b => b.onclick = () => setKind(b.dataset.kind));
  setKind('fecha');
  $('writeForm').onsubmit = async e => {
    e.preventDefault();
    const p = C.partner(); if (!p) { C.toast('Primero conecta a tu pareja'); return; }
    const k = writeKind, body = $('wBody').value.trim(); if (!body) { C.toast('Escribe tu mensaje'); return; }
    const row = { couple_id: S.me.couple_id, user_id: ME(), to_user: p.user_id, body, kind: k === 'nota' ? 'nota' : 'carta', title: k === 'nota' ? null : ($('wTitle').value.trim() || null) };
    if (k === 'fecha') {
      const d = $('wDate').value;
      if (d < ymd()) { C.toast('Elige una fecha de hoy en adelante'); return; }
      row.open_at = d + 'T00:00:00-06:00';
    }
    if (k === 'cuando') row.when_text = $('wWhen').value;
    const btn = $('writeForm').querySelector('button[type=submit]');
    if (sending(btn)) return;
    const { error } = await busyText(btn, 'Enviando…', () => sb.from('letters').insert(row));
    if (error) { fail(error); return; }
    $('wBody').value = ''; $('wTitle').value = ''; $('wDate').value = '';
    C.closeSheet(); C.toast(k === 'nota' ? 'Notita escondida' : 'Carta enviada', k === 'nota' ? 'i-lock' : 'i-letter'); C.refreshSoon();
    sendSoft(k === 'fecha' ? 'Te escribió una carta 💌 Se abre el ' + fmt(row.open_at.slice(0, 10)) : k === 'cuando' ? 'Te dejó una carta para un momento especial 💌' : 'Tienes una sorpresa en la app 💌', 'carta');
  };
  $('readDel').onclick = async () => {
    const l = reading; if (!l || sending($('readDel'))) return;
    const priv = l.kind === 'privada', p = C.partner();
    const ask = l.user_id === ME() && !l.opened_at && !priv ? '¿Borrar esta carta? ' + (p ? p.name : 'Tu pareja') + ' ya no la podrá abrir.'
      : (priv ? '¿Borrar este mensaje' : '¿Borrar esta carta') + ' para los dos?';
    if (!confirm(ask)) return;
    const { error } = await C.busy($('readDel'), () => sb.from('letters').delete().eq('id', l.id));
    if (error) { fail(error); return; }
    C.closeSheet(); C.toast(priv ? 'Mensaje borrado' : 'Carta borrada'); C.refreshSoon();
  };
  // Con teclado: Escape cierra la notita sorpresa.
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('surprise').hidden) $('surpriseOk').click(); });
}
const canOpen = l => !l.open_at || new Date(l.open_at) <= new Date();
function letterRow(icon, title, meta, onClick, cls) {
  const li = el('li'), b = el(onClick ? 'button' : 'div', 'env ' + (cls || ''));
  if (onClick) { b.type = 'button'; b.onclick = onClick; }
  const ic = el('span', 'envIc'); ic.innerHTML = '<svg aria-hidden="true"><use href="#' + icon + '"/></svg>';
  const t = el('span', 't'); t.append(el('b', null, title), el('small', null, meta));
  b.append(ic, t); li.append(b); return li;
}
function untilText(iso) {
  const day = ymd(new Date(iso)), n = C.daysTo(C.parseDay(day));
  return n === 0 ? 'Se abre hoy' : n === 1 ? 'Se abre mañana' : 'Se abre el ' + fmt(day) + (n > 0 ? ' · faltan ' + n + ' días' : '');
}
let openingLetter = false;
async function openAndRead(id) {
  if (openingLetter) return;
  openingLetter = true;
  let data, e2;
  try {
    const { error } = await sb.rpc('open_letter', { p_id: id });
    if (error) { fail(error); return; }
    ({ data, error: e2 } = await sb.from('letters').select('*').eq('id', id).single());
  } finally { openingLetter = false; }
  if (e2) { fail(e2); return; }
  readLetter(data); C.refreshSoon();
  if (data.kind !== 'privada') sendSoft('Abrió tu carta 💌', 'carta-abierta');
}
function readLetter(l) {
  reading = l;
  const mine = l.user_id === ME(), p = C.partner();
  $('readMeta').textContent = (mine ? 'Para ' + (p ? p.name : 'tu pareja') : 'De ' + C.nameOf(l.user_id)) + ' · ' + fmt(ymd(new Date(l.created_at)));
  $('readTitle').textContent = l.title || (l.kind === 'privada' ? 'Solo para ustedes' : l.kind === 'nota' ? 'Notita' : l.when_text ? 'Para ' + l.when_text : 'Carta');
  $('readBody').textContent = l.body;
  $('p-read').dataset.priv = l.kind === 'privada' ? '1' : ''; C.openSheet('read', l.kind === 'privada' ? 'Mensaje' : 'Carta');
}
function renderLetters() {
  const inn = $('lettersIn'), out = $('lettersOut'); inn.replaceChildren(); out.replaceChildren();
  const sealed = S.sealed.filter(l => l.kind === 'carta');
  const toMe = S.letters.filter(l => l.to_user === ME() && l.kind !== 'privada');
  for (const l of sealed) {
    if (l.open_at) inn.append(letterRow('i-lock', l.title || 'Carta sellada', 'De ' + l.from_name + ' · ' + untilText(l.open_at), () => C.toast('Todavía no. ' + untilText(l.open_at), 'i-hourglass'), 'locked'));
    else inn.append(letterRow('i-letter', l.title || 'Carta', 'De ' + l.from_name + ' · Ábrela ' + (l.when_text || 'cuando quieras'), () => { if (confirm('¿Abrir "' + (l.title || 'la carta') + '"? Ábrela ' + (l.when_text || 'cuando quieras') + '.')) openAndRead(l.id); }, 'ready'));
  }
  for (const l of toMe.filter(l => !l.opened_at)) inn.append(letterRow('i-letter', l.title || 'Carta', 'De ' + C.nameOf(l.user_id) + ' · ¡Ya puedes abrirla!', () => openAndRead(l.id), 'ready new'));
  for (const l of toMe.filter(l => l.opened_at)) inn.append(letterRow('i-letter', l.title || (l.kind === 'nota' ? 'Notita' : 'Carta'), 'De ' + C.nameOf(l.user_id) + ' · ' + fmtShort(ymd(new Date(l.created_at))), () => readLetter(l), 'open'));
  if (!inn.children.length) inn.append(el('li', 'none', 'Aún no hay cartas para ti.'));
  const mine = S.letters.filter(l => l.user_id === ME() && l.kind !== 'privada');
  for (const l of mine) {
    const st = l.opened_at ? 'La abrió ' + C.ago(l.opened_at) : l.open_at && !canOpen(l) ? untilText(l.open_at) : l.kind === 'nota' ? 'Esperando a que abra la app' : 'Sin abrir';
    out.append(letterRow(l.opened_at ? 'i-check' : 'i-letter', l.title || (l.kind === 'nota' ? 'Notita sorpresa' : l.when_text ? 'Para ' + l.when_text : 'Carta'), st, () => readLetter(l), 'open'));
  }
  if (!mine.length) out.append(el('li', 'none', 'Escríbele algo para un día especial, o para cuando lo necesite.'));
  const n = toMe.filter(l => !l.opened_at).length;
  $('letterBadge').hidden = !n; $('letterBadge').textContent = n;
  $('letterBadge').setAttribute('aria-label', C.plural(n, 'carta sin abrir', 'cartas sin abrir'));
}

// Notitas sorpresa: aparecen al abrir la app.
let surpriseBusy = false;
const shownNotes = new Set();
async function showSurprises() {
  if (surpriseBusy) return;
  const notes = S.sealed.filter(l => l.kind === 'nota' && !shownNotes.has(l.id));
  if (!notes.length) return;
  surpriseBusy = true;
  let opened = 0;
  const before = document.activeElement;
  try {
    for (const n of notes) {
      shownNotes.add(n.id);
      // Si falla (sin señal), se vuelve a intentar en la siguiente recarga.
      const { error } = await sb.rpc('open_letter', { p_id: n.id });
      if (error) { shownNotes.delete(n.id); continue; }
      const { data } = await sb.from('letters').select('body').eq('id', n.id).single();
      opened++;
      if (!data) continue;
      await new Promise(done => {
        $('surpriseTitle').textContent = 'Una notita de ' + n.from_name;
        $('surpriseBody').textContent = data.body;
        const box = $('surprise'); box.hidden = false; void box.offsetHeight; box.classList.add('open');
        $('surpriseOk').focus({ preventScroll: true });
        $('surpriseOk').onclick = () => { box.classList.remove('open'); setTimeout(() => { box.hidden = true; done(); }, reduced.matches ? 0 : 220); };
      });
      sendSoft('Encontró tu notita 💌', 'nota');
    }
  } finally { surpriseBusy = false; }
  if (before && before.focus && before.isConnected) before.focus({ preventScroll: true });
  if (opened) C.refreshSoon();
}

// ---------- planes ----------
const doneSeen = new Set(); let plansReady = false;
let donePlan = null, resetDonePick, spinPick = null;
function bindPlans() {
  resetDonePick = bindPick('doneFile', 'donePrev', 'donePickText', 'Agregar la foto de ese día (opcional)');
  const addPlan = (form, input, kind, msg, ic) => { $(form).onsubmit = async e => {
    e.preventDefault();
    const title = $(input).value.trim(); if (!title) { C.toast('Escribe algo primero'); return; }
    if (S.plans.some(p => p.kind === kind && !p.done_on && p.title.toLowerCase() === title.toLowerCase())) { C.toast('Eso ya está en la lista'); return; }
    if (sending($(form).querySelector('button'))) return;
    const { error } = await C.busy($(form).querySelector('button'), () => sb.from('plans').insert({ couple_id: S.me.couple_id, user_id: ME(), title, kind }));
    if (error) { fail(error); return; }
    $(input).value = ''; C.toast(msg, ic); C.refreshSoon();
  }; };
  addPlan('planForm', 'planText', 'plan', 'Agregado a la lista', 'i-check');
  addPlan('dateForm', 'dateText', 'cita', 'Idea agregada a la ruleta', 'i-sparkle');
  $('doneForm').onsubmit = async e => {
    e.preventDefault();
    const p = donePlan, btn = $('doneForm').querySelector('button[type=submit]'); if (!p || sending(btn)) return;
    try {
      await busyText(btn, 'Guardando…', async () => {
        const f = $('doneFile').files[0], date = $('doneDate').value;
        const ph = f ? await uploadPhoto(f, { caption: p.title, taken_on: date }) : null;
        const { error } = await sb.from('plans').update({ done_on: date, photo_id: ph ? ph.id : p.photo_id }).eq('id', p.id);
        if (error) { await dropPhoto(ph); throw error; }
      });
    } catch (err) { fail(err); return; }
    resetDonePick(); C.closeSheet(); C.toast('¡Hecho!', 'i-sparkle'); C.refreshSoon();
  };
  $('spinBtn').onclick = spin;
  $('spinKeep').onclick = async () => {
    if (!spinPick || sending($('spinKeep'))) return;
    const { error } = await C.busy($('spinKeep'), () => sb.from('plans').insert({ couple_id: S.me.couple_id, user_id: ME(), title: spinPick, kind: 'plan' }));
    if (error) { fail(error); return; }
    $('spinKeep').hidden = true; C.toast('Agregado a "Juntos"', 'i-check'); C.refreshSoon();
  };
  $('wishAdd').onclick = () => C.openSheet('wish');
  $('wishForm').onsubmit = async e => {
    e.preventDefault();
    const title = $('wishTitle').value.trim(); if (!title) { C.toast('Escribe qué te gustaría'); return; }
    const raw = $('wishLink').value.trim(), link = raw ? cleanLink(raw) : null;
    if (raw && !link) { C.toast(raw.length > 500 ? 'Ese link es muy largo para guardarlo.' : 'Ese link no se ve bien. Cópialo completo.'); return; }
    if (sending($('wishForm').querySelector('button'))) return;
    const { error } = await C.busy($('wishForm').querySelector('button'), () => sb.from('wishes').insert({ couple_id: S.me.couple_id, user_id: ME(), title, link, note: $('wishNote').value.trim() || null }));
    if (error) { fail(error); return; }
    $('wishTitle').value = ''; $('wishLink').value = ''; $('wishNote').value = '';
    C.closeSheet(); C.toast('Deseo guardado', 'i-gift'); C.refreshSoon();
  };
  $('likeForm').onsubmit = async e => {
    e.preventDefault();
    const text = $('likeIn').value.trim(); if (!text) { C.toast('Escribe algo primero'); return; }
    if (sending($('likeForm').querySelector('button'))) return;
    const { error } = await C.busy($('likeForm').querySelector('button'), () => sb.from('likes').insert({ couple_id: S.me.couple_id, user_id: ME(), text }));
    if (error) { fail(error); return; }
    $('likeIn').value = ''; C.toast('Guardado', 'i-heart'); C.refreshSoon();
    sendSoft('Escribió algo que le gusta de ti 💗', 'me-gusta');
  };
}
// Lo que comparte una tienda suele venir como "Mira esto https://…": se queda solo el link.
function cleanLink(t) {
  const m = t.match(/https?:\/\/\S+/i);
  const u = m ? m[0].replace(/[).,;!?]+$/, '') : !/\s/.test(t) && /^[^/]+\.[a-z]{2,}(\/|\?|$)/i.test(t) ? 'https://' + t : '';
  return u && u.length <= 500 ? u : null;
}
const short = t => t.length > 40 ? t.slice(0, 39).trim() + '…' : t;
function delBtn(label, fn, ask = '¿' + label + '?') {
  const x = el('button'); x.type = 'button'; x.innerHTML = C.X_ICON; x.setAttribute('aria-label', label);
  x.onclick = async () => { if (sending(x) || !confirm(ask)) return; const { error } = await C.busy(x, fn); if (error) fail(error); else { C.toast('Borrado'); C.refreshSoon(); } };
  return x;
}
let doneOpen = false;
function renderPlans() {
  const ul = $('planList'); ul.replaceChildren();
  const list = S.plans.filter(p => p.kind === 'plan');
  const todo = list.filter(p => !p.done_on), done = list.filter(p => p.done_on).sort((a, b) => a.done_on < b.done_on ? 1 : -1);
  // Lo ya hecho queda junto y plegado, para que arriba solo se vea lo pendiente.
  let doneBox = null;
  if (done.length) {
    const d = el('details', 'secBox doneBox'), s = el('summary', null, 'Ya lo hicimos (' + done.length + ')');
    doneBox = el('ul', 'list checks'); d.append(s, doneBox); d.open = doneOpen; d.ontoggle = () => { doneOpen = d.open; };
    const old = $('doneList'); d.id = 'doneList'; if (old) old.replaceWith(d); else ul.after(d);
    if (done.some(p => plansReady && !doneSeen.has(p.id))) d.open = true;
  } else $('doneList')?.remove();
  for (const p of [...todo, ...done]) {
    const li = el('li', p.done_on ? 'done' : ''), ck = el('button', 'ck');
    if (p.done_on && plansReady && !doneSeen.has(p.id)) li.classList.add('justdone');
    if (p.done_on) doneSeen.add(p.id); else doneSeen.delete(p.id);
    ck.type = 'button'; ck.innerHTML = '<svg aria-hidden="true"><use href="#i-check"/></svg>';
    ck.setAttribute('aria-label', (p.done_on ? 'Hecho: ' : 'Marcar como hecho: ') + p.title);
    ck.setAttribute('aria-pressed', !!p.done_on);
    ck.onclick = async () => {
      if (!p.done_on) { donePlan = p; $('doneTitle').textContent = p.title; $('doneDate').max = ymd(); $('doneDate').value = ymd(); resetDonePick(); C.openSheet('done'); return; }
      if (!confirm('¿Regresar "' + p.title + '" a los pendientes?')) return;
      const { error } = await sb.from('plans').update({ done_on: null }).eq('id', p.id);
      if (error) fail(error); else C.refreshSoon();
    };
    const box = el('div', 't', p.title);
    if (p.done_on) box.append(el('small', null, 'Lo hicieron el ' + fmt(p.done_on)));
    li.append(ck, box);
    const ph = p.photo_id && photoById(p.photo_id);
    if (ph) li.append(thumb(ph));
    li.append(delBtn('Borrar "' + p.title + '"', () => sb.from('plans').delete().eq('id', p.id), '¿Borrar "' + p.title + '"?' + (ph ? ' La foto se queda en el álbum.' : '')));
    (p.done_on ? doneBox : ul).append(li);
  }
  if (!list.length) ul.append(el('li', 'none', 'Viajes, comidas, locuras… lo que quieran hacer juntos.'));
  plansReady = true;
}
// Ideas propias = citas agregadas + lugares por probar ("Ir a <lugar>"), sin repetir.
const placeIdeas = () => (S.placesPend || []).map(n => 'Ir a ' + n);
function ownDates() {
  const citas = S.plans.filter(p => p.kind === 'cita');
  const titles = citas.map(p => p.title);
  return { citas, all: [...new Set([...titles, ...placeIdeas()])] };
}
function datePool() {
  const { all } = ownDates();
  return all.length >= 3 ? all : [...all, ...DATE_IDEAS];
}
function renderDates() {
  const { citas: own, all } = ownDates(), ul = $('dateList'); ul.replaceChildren();
  const lugares = placeIdeas().length;
  $('dateHint').textContent = all.length >= 3
    ? 'La ruleta escoge entre sus ' + all.length + ' ideas' + (lugares ? ' (incluye ' + C.plural(lugares, 'lugar por probar', 'lugares por probar') + ').' : '.')
    : all.length ? 'Llevan ' + all.length + ' de 3 ideas suyas. Mientras, la ruleta las mezcla con ' + DATE_IDEAS.length + ' de la app.'
    : 'La ruleta usa ' + DATE_IDEAS.length + ' ideas de la app. Con 3 suyas, usa solo las suyas.';
  for (const p of own) { const li = el('li'); li.append(el('div', null, p.title), delBtn('Borrar "' + p.title + '"', () => sb.from('plans').delete().eq('id', p.id))); ul.append(li); }
}
let spinning = false;
async function spin() {
  if (spinning) return;
  const pool = datePool(), out = $('spinText');
  spinning = true; $('spinBtn').disabled = true; $('spinKeep').hidden = true;
  out.setAttribute('aria-live', 'off'); // el lector solo anuncia la idea elegida, no cada giro
  const pick = pool[Math.floor(Math.random() * pool.length)];
  if (!reduced.matches) {
    // Pasa rápido por varias ideas y va frenando, como una ruleta.
    let last = '';
    for (let i = 0; i < 16; i++) {
      let t; do { t = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && t === last);
      last = t; out.textContent = t; out.classList.remove('tick'); void out.offsetWidth; out.classList.add('tick');
      await new Promise(r => setTimeout(r, 45 + i * i * 1.6));
    }
  }
  out.setAttribute('aria-live', 'polite'); out.textContent = ''; out.textContent = pick; out.classList.remove('tick'); void out.offsetWidth; out.classList.add('land');
  setTimeout(() => out.classList.remove('land'), 600);
  spinPick = pick; spinning = false; $('spinBtn').disabled = false; $('spinBtn').textContent = 'Girar otra vez';
  $('spinKeep').hidden = S.plans.some(p => p.kind === 'plan' && p.title === pick);
}
const wishIc = done => { const s = el('span', 'wIc' + (done ? ' on' : '')); s.innerHTML = '<svg aria-hidden="true"><use href="#' + (done ? 'i-check' : 'i-gift') + '"/></svg>'; return s; };
function renderWishes() {
  const p = C.partner();
  $('wishPartnerTitle').textContent = p ? 'Lo que quiere ' + p.name : 'Lo que quiere tu pareja';
  const theirs = $('wishPartner'), mine = $('wishMine'); theirs.replaceChildren(); mine.replaceChildren();
  const linkOf = w => { if (!w.link || !/^https?:\/\//i.test(w.link)) return null; const a = el('a', 'lnk', 'Ver'); a.setAttribute('aria-label', 'Ver link de ' + w.title); a.href = w.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
  for (const w of S.wishes.filter(w => w.user_id !== ME())) {
    const bought = S.bought.some(b => b.wish_id === w.id), li = el('li', bought ? 'done' : '');
    const box = el('div', 't', w.title); if (w.note) box.append(el('small', null, w.note));
    const tg = el('button', 'buy' + (bought ? ' on' : ''), bought ? 'Ya lo compré ✓' : 'Ya lo compré'); tg.type = 'button'; tg.setAttribute('aria-pressed', bought);
    tg.onclick = async () => {
      if (sending(tg)) return;
      const { error } = await C.busy(tg, () => bought ? sb.from('wish_bought').delete().eq('wish_id', w.id) : sb.from('wish_bought').insert({ wish_id: w.id, couple_id: S.me.couple_id, user_id: ME() }));
      // 23505: ya lo marcó la otra persona desde su teléfono; no es un error.
      if (error && error.code === '23505') { C.toast('Ya estaba marcado'); C.refreshSoon(); return; }
      if (error) fail(error); else { C.toast(bought ? 'Desmarcado' : 'Guardado. ' + (p ? p.name : 'Tu pareja') + ' no lo ve'); C.refreshSoon(); }
    };
    li.prepend(wishIc(bought)); li.append(box); const a = linkOf(w); if (a) li.append(a); li.append(tg); theirs.append(li);
  }
  if (!theirs.children.length) theirs.append(el('li', 'none', p ? p.name + ' aún no agrega deseos.' : 'Cuando tu pareja se una, aquí verás sus deseos.'));
  for (const w of S.wishes.filter(w => w.user_id === ME())) {
    const li = el('li'), box = el('div', 't', w.title); if (w.note) box.append(el('small', null, w.note));
    li.append(wishIc(false), box); const a = linkOf(w); if (a) li.append(a);
    li.append(delBtn('Borrar "' + w.title + '"', () => sb.from('wishes').delete().eq('id', w.id))); mine.append(li);
  }
  if (!mine.children.length) mine.append(el('li', 'none', 'Agrega cosas que te gustaría tener. Tu pareja las verá.'));
}
function renderLikes() {
  const p = C.partner();
  $('likesToMeTitle').textContent = p ? 'Lo que a ' + p.name + ' le gusta de ti' : 'Lo que le gusta de ti';
  $('likesFromMeTitle').textContent = p ? 'Lo que te gusta de ' + p.name : 'Lo que te gusta';
  const a = $('likesToMe'), b = $('likesFromMe'); a.replaceChildren(); b.replaceChildren();
  for (const l of S.likes) {
    const li = el('li'); li.append(el('div', null, l.text));
    if (l.user_id === ME()) { li.append(delBtn('Borrar "' + short(l.text) + '"', () => sb.from('likes').delete().eq('id', l.id))); b.append(li); } else a.append(li);
  }
  if (!a.children.length) a.append(el('li', 'none', 'Todavía nada… pero seguro hay mucho.'));
  if (!b.children.length) b.append(el('li', 'none', 'Escribe lo primero que se te venga a la mente.'));
}

// ---------- calendario ----------
function renderCalendar() {
  const t = C.today0(), end = new Date(t.getFullYear() + 1, t.getMonth(), t.getDate()), items = [];
  for (const e of S.events) { const o = C.nextOcc(e.date, e.yearly); if (o) items.push({ name: e.name, date: o }); }
  for (const m of C.milestones()) items.push(m);
  for (const l of S.sealed) if (l.open_at) items.push({ name: 'Se abre una carta de ' + l.from_name, date: C.parseDay(ymd(new Date(l.open_at))) });
  for (const l of S.letters) if (l.user_id === ME() && l.open_at && !canOpen(l)) items.push({ name: 'Se abre tu carta "' + (l.title || 'Carta') + '"', date: C.parseDay(ymd(new Date(l.open_at))) });
  const list = items.filter(i => i.date >= t && i.date <= end).sort((a, b) => a.date - b.date);
  const box = $('calList'); box.replaceChildren();
  if (!list.length) { box.append(emptyState('Aún no hay fechas. Agreguen cumpleaños, viajes o lo que quieran recordar.', 'Agregar fecha', () => C.openSheet('events'))); return; }
  let month = '', ul;
  for (const i of list) {
    const m = i.date.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    if (m !== month) { month = m; box.append(el('h3', 'month', cap(m))); ul = el('ul', 'cal'); box.append(ul); }
    const li = el('li'), n = C.daysTo(i.date);
    const day = el('span', 'day', String(i.date.getDate()));
    day.append(el('small', null, i.date.toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')));
    if (n === 0) li.className = 'today';
    li.append(day, el('span', 't', i.name), el('small', null, n === 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días'));
    ul.append(li);
  }
}

// ---------- privado (candado en este teléfono) ----------
let unlocked = false, pinMode = null, pinBuf = '', pinFirst = '', pinFails = +localStorage.getItem('pinFails') || 0, pinWait = +localStorage.getItem('pinWait') || 0, afterUnlock = null;
const lockKey = () => 'nosotros-candado-' + S.user.id;
const getLock = () => { try { return JSON.parse(localStorage.getItem(lockKey()) || 'null'); } catch { return null; } };
const setLock = v => v ? localStorage.setItem(lockKey(), JSON.stringify(v)) : localStorage.removeItem(lockKey());
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function hashPin(pin, salt) { return b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin))); }
async function bioAvailable() { try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; } }

export function openPrivate() {
  if (!S.v2) { C.toast('Falta correr schema2.sql en Supabase'); return; }
  const go = () => { if (view !== 'memories') showView('memories'); selectPane('memSeg', 'private'); };
  if (unlocked) { go(); return; }
  const lock = getLock();
  startPin(lock ? 'unlock' : 'create', go);
  if (lock && lock.cred) bioUnlock();
}
export function lockPrivate() {
  if (!unlocked) return;
  unlocked = false; renderPrivate();
  if (!$('pane-private').hidden) selectPane('memSeg', 'album');
  clearPrivateSheets();
  // El borrador del mensaje y la foto privada a medias tampoco se quedan en la página.
  $('privMsg').value = ''; $('privMsg').style.height = '';
  if (photoPriv) photoMode(false);
}
// Nada privado se queda en la página: ni a la vista ni en una hoja que ya se cerró.
function clearPrivateSheets() {
  for (const [panel, ids] of [['p-read', ['readMeta', 'readTitle', 'readBody']], ['p-photo', ['viewCap', 'viewMeta']]]) {
    if (!$(panel).dataset.priv) continue;
    $(panel).dataset.priv = '';
    ids.forEach(i => { $(i).textContent = ''; });
    if (panel === 'p-photo') { $('viewImg').removeAttribute('src'); $('viewImg').alt = 'Foto'; viewing = null; } else reading = null;
    if ($(panel).classList.contains('on')) C.closeSheet();
  }
}
function startPin(mode, then) {
  pinMode = mode; pinBuf = ''; pinFirst = ''; afterUnlock = then;
  const lock = getLock();
  $('pinTitle').textContent = mode === 'create' ? 'Crea un PIN de 4 números' : 'Escribe tu PIN';
  $('pinMsg').textContent = mode === 'create' ? 'Protege Privado en este teléfono.' : '';
  $('pinBio').hidden = !(mode === 'unlock' && lock && lock.cred);
  $('pinForgot').hidden = mode !== 'unlock'; $('pinPassForm').hidden = true; $('pinPass').value = '';
  drawDots(); C.openSheet('pin', 'Privado');
  if (Date.now() < pinWait) showWait();
}
let waitTimer;
// La espera cuenta hacia atrás a la vista, en lugar de quedarse en "30 s".
function showWait() {
  clearInterval(waitTimer);
  const tick = () => {
    const s = Math.ceil((pinWait - Date.now()) / 1000);
    if (s <= 0 || !pinMode) { clearInterval(waitTimer); if (pinMode) $('pinMsg').textContent = 'Ya puedes intentar otra vez.'; return; }
    $('pinMsg').textContent = 'Demasiados intentos. Espera ' + s + ' s.';
  };
  tick(); waitTimer = setInterval(tick, 500);
}
function drawDots() { $('pinDots').querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < pinBuf.length)); }
function shake() { const d = $('pinDots'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); if (navigator.vibrate) navigator.vibrate(60); }
let pinChecking = false;
async function pinDigit(k) {
  // Mientras se compara un PIN, las teclas que lleguen no abren otra comparación (contaría doble).
  if (!pinMode || pinChecking) return;
  if (Date.now() < pinWait) { showWait(); return; }
  if (k === 'del') { pinBuf = pinBuf.slice(0, -1); drawDots(); return; }
  if (pinBuf.length >= 4) return;
  pinBuf += k; drawDots();
  if (pinBuf.length < 4) return;
  const pin = pinBuf; pinBuf = '';
  pinChecking = true;
  try { await judgePin(pin); } finally { pinChecking = false; }
}
async function judgePin(pin) {
  await new Promise(r => setTimeout(r, 120));
  if (pinMode === 'create') { pinFirst = pin; pinMode = 'confirm'; $('pinTitle').textContent = 'Escríbelo otra vez'; $('pinMsg').textContent = ''; drawDots(); return; }
  if (pinMode === 'confirm') {
    if (pin !== pinFirst) { pinMode = 'create'; $('pinTitle').textContent = 'Crea un PIN de 4 números'; $('pinMsg').textContent = 'No coincidieron, otra vez.'; shake(); drawDots(); return; }
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    setLock({ salt, hash: await hashPin(pin, salt) });
    unlocked = true; finishUnlock();
    if (await bioAvailable() && confirm('¿Quieres abrir Privado con Face ID o huella?')) await enableBio();
    return;
  }
  const lock = getLock();
  if (lock && await hashPin(pin, lock.salt) === lock.hash) { pinFails = 0; pinWait = 0; localStorage.removeItem('pinFails'); localStorage.removeItem('pinWait'); unlocked = true; finishUnlock(); return; }
  // Cada 5 fallos hay una espera, y cada espera dura más (30 s, 60 s…, máximo 10 min). El contador no se reinicia.
  pinFails++; localStorage.setItem('pinFails', pinFails); shake(); drawDots();
  const en = pinFails % 5;
  if (en === 0) { pinWait = Date.now() + Math.min(30000 * (pinFails / 5), 600000); localStorage.setItem('pinWait', pinWait); showWait(); }
  else $('pinMsg').textContent = 'PIN incorrecto' + (en >= 3 ? '. ' + (5 - en === 1 ? 'Queda 1 intento' : 'Quedan ' + (5 - en) + ' intentos') + ' antes de esperar.' : '');
}
function finishUnlock() {
  pinMode = null; const then = afterUnlock; afterUnlock = null;
  const dots = $('pinDots'); dots.classList.add('ok'); pinBuf = '1234'; drawDots();
  setTimeout(() => {
    dots.classList.remove('ok'); pinBuf = ''; drawDots();
    C.closeSheet(); renderPrivate(); renderLockSettings(); if (then) then();
  }, reduced.matches ? 0 : 260);
}
async function enableBio() {
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'Nosotros' },
      user: { id: new TextEncoder().encode(S.user.id).slice(0, 64), name: 'Nosotros · ' + S.me.name, displayName: S.me.name },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000 } });
    const lock = getLock(); lock.cred = b64(cred.rawId); setLock(lock);
    C.toast('Listo: Face ID / huella activado'); renderLockSettings();
  } catch { C.toast('No se pudo activar en este teléfono'); }
}
async function bioUnlock() {
  const lock = getLock(); if (!lock || !lock.cred) return;
  try {
    await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64(lock.cred) }], userVerification: 'required', timeout: 60000 } });
    unlocked = true; finishUnlock();
  } catch { $('pinMsg').textContent = 'Usa tu PIN'; }
}
function forgotPin() {
  $('pinPassForm').hidden = false; $('pinForgot').hidden = true; $('pinMsg').textContent = 'Para cambiar el PIN, escribe la contraseña de tu cuenta.'; $('pinPass').focus();
}
async function checkPass(pass) {
  // Se comprueba con una sesión aparte, sin cerrar la de la app.
  const tmp = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'nosotros-verificar' } });
  const { error } = await tmp.auth.signInWithPassword({ email: S.user.email, password: pass });
  if (error) { $('pinMsg').textContent = /invalid login|credentials/i.test(error.message || '') ? 'Contraseña incorrecta' : 'No hay conexión. Intenta de nuevo.'; return; }
  await tmp.auth.signOut({ scope: 'local' });
  $('pinPass').value = ''; $('pinPassForm').hidden = true;
  setLock(null); const then = resetPin ? relockPin : afterUnlock; resetPin = false; startPin('create', then);
}
function bindPrivate() {
  const pad = $('pinPad');
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del']) {
    if (!k) { pad.append(el('span')); continue; }
    const b = el('button', 'key', k === 'del' ? '⌫' : k); b.type = 'button';
    if (k === 'del') b.setAttribute('aria-label', 'Borrar');
    b.onclick = () => pinDigit(k); pad.append(b);
  }
  document.addEventListener('keydown', e => { if (pinMode && $('p-pin').classList.contains('on') && e.target.tagName !== 'INPUT') { if (/^\d$/.test(e.key)) pinDigit(e.key); else if (e.key === 'Backspace') pinDigit('del'); } });
  $('pinBio').onclick = bioUnlock;
  $('pinForgot').onclick = forgotPin;
  $('pinPassForm').onsubmit = e => { e.preventDefault(); const v = $('pinPass').value; if (v) C.busy($('pinPassForm').querySelector('button'), () => checkPass(v)); };
  // Al cerrar a propósito también se suelta lo que estaba a medias (mensaje o foto sin guardar).
  $('privLock').onclick = () => {
    $('privMsg').value = ''; $('privMsg').style.height = ''; if (photoPriv) photoMode(false);
    lockPrivate(); C.toast('Privado cerrado', 'i-lock');
  };
  $('privPhotoAdd').onclick = () => { photoMode(true); C.openSheet('photoAdd', 'Foto privada'); };
  // Crear o cambiar el PIN desde Ajustes no deja Privado abierto.
  $('lockReset').onclick = () => {
    if (!getLock()) { startPin('create', relockPin); return; }
    // Si se olvidó el PIN y se recupera con la contraseña, se crea el nuevo una sola vez y no se vuelve a pedir.
    resetPin = true;
    startPin('unlock', () => { resetPin = false; unlocked = false; startPin('create', relockPin); });
  };
  $('bioToggle').onclick = async () => {
    const lock = getLock(); if (!lock) return;
    if (lock.cred) { delete lock.cred; setLock(lock); C.toast('Face ID / huella desactivado'); renderLockSettings(); }
    // Activarla pide antes el PIN: si no, cualquiera con el teléfono en la mano registraría su propia huella.
    else if (unlocked) await enableBio();
    else startPin('unlock', async () => { unlocked = false; renderPrivate(); await enableBio(); });
  };
  // El campo crece con lo que se escribe (hasta 120 px) y se regresa a una línea al enviar.
  $('privMsg').oninput = e => { const t = e.target; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px'; };
  $('privMsgForm').onsubmit = async e => {
    e.preventDefault();
    const p = C.partner(); if (!p) { C.toast('Primero conecta a tu pareja'); return; }
    const body = $('privMsg').value.trim(); if (!body) { C.toast('Escribe tu mensaje'); return; }
    if (sending($('privMsgForm').querySelector('button'))) return;
    const { error } = await C.busy($('privMsgForm').querySelector('button'), () => sb.from('letters').insert({ couple_id: S.me.couple_id, user_id: ME(), to_user: p.user_id, kind: 'privada', body }));
    if (error) { fail(error); return; }
    $('privMsg').value = ''; $('privMsg').style.height = ''; C.toast('Enviado', 'i-lock'); C.refreshSoon(); sendSoft('Te mandó algo 💌', 'privado');
  };
}
// Los mensajes privados nuevos se marcan como leídos cuando Privado está a la vista.
let openingMsgs = false, msgsFailed = false;
const triedMsgs = new Set();
async function openPrivateMsgs() {
  if (openingMsgs || !unlocked || view !== 'memories' || document.hidden || $('pane-private').hidden) return;
  const fresh = S.sealed.filter(l => l.kind === 'privada' && !triedMsgs.has(l.id));
  if (!fresh.length) return;
  openingMsgs = true; msgsFailed = false;
  let ok = false;
  try {
    await Promise.all(fresh.map(async l => {
      triedMsgs.add(l.id);
      const { error } = await sb.rpc('open_letter', { p_id: l.id });
      if (error) { triedMsgs.delete(l.id); msgsFailed = true; } else ok = true;
    }));
  } finally { openingMsgs = false; }
  if (ok) C.refreshSoon();
  if (msgsFailed) renderMsgs();
}
// Puntito en el segmento Privado (sin decir qué es).
function privDot() {
  const n = S.sealed.filter(l => l.kind === 'privada').length, b = document.querySelector('#memSeg [data-pane=private]');
  b.classList.toggle('hasNew', n > 0);
  b.setAttribute('aria-label', 'Privado, con candado' + (n ? ', ' + C.plural(n, 'mensaje nuevo', 'mensajes nuevos') : ''));
}
function renderPrivate() {
  const grid = $('privAlbum');
  const atEnd = nearEnd();
  grid.replaceChildren(); $('privMsgs').replaceChildren();
  privDot();
  if (!unlocked) return;
  const ph = S.photos.filter(p => p.private);
  for (const p of ph) grid.append(thumb(p));
  if (!ph.length) grid.append(el('p', 'hint', 'Las fotos de aquí no salen en el álbum ni en "Hace un año".'));
  renderMsgs(atEnd);
  openPrivateMsgs();
}
const when = ts => Date.now() - new Date(ts) < 7 * 864e5 ? C.ago(ts) : fmtShort(ymd(new Date(ts)));
// ¿Se está viendo el final de la conversación? Se mide antes de repintar.
const nearEnd = () => $('privMsgForm').getBoundingClientRect().bottom - innerHeight < 120;
function renderMsgs(atEnd = nearEnd()) {
  const msgs = $('privMsgs'); msgs.replaceChildren();
  if (!unlocked) return;
  // Como chat: el más viejo arriba y el más nuevo justo arriba del campo para escribir.
  const list = S.letters.filter(l => l.kind === 'privada').slice().reverse();
  const waiting = S.sealed.filter(l => l.kind === 'privada').length;
  for (const l of list) {
    const li = el('li', 'bubble' + (l.user_id === ME() ? ' me' : ''));
    li.append(el('p', null, l.body), el('small', null, (l.user_id === ME() ? 'Tú' : C.nameOf(l.user_id)) + ' · ' + when(l.created_at)));
    li.tabIndex = 0;
    li.onclick = () => readLetter(l);
    li.onkeydown = e => { if (e.key === 'Enter') readLetter(l); };
    msgs.append(li);
  }
  if (waiting && msgsFailed) {
    const li = el('li'), b = el('button', 'primary ghost', 'No se pudo abrir. Reintentar'); b.type = 'button'; b.onclick = () => { msgsFailed = false; renderMsgs(); openPrivateMsgs(); };
    li.append(b); msgs.append(li);
  } else if (waiting) msgs.append(el('li', 'none', 'Abriendo ' + C.plural(waiting, 'mensaje nuevo', 'mensajes nuevos') + '…'));
  if (!list.length && !waiting) msgs.append(el('li', 'none', 'Aquí pueden mandarse cosas solo para ustedes. Se notifican sin decir qué es.'));
  // Uno nuevo baja la vista solo si ya se estaba abajo (o es propio); si se lee más arriba, no se mueve.
  const newest = list[list.length - 1];
  if (newest && newest.id !== lastPriv) { lastPriv = newest.id; if (atEnd || newest.user_id === ME()) toLastPriv(); }
}
// Baja al final de la conversación (si está oculta, no hace nada).
let lastPriv = '';
const toLastPriv = () => requestAnimationFrame(() => { if (unlocked && $('privMsgForm').offsetParent) $('privMsgForm').scrollIntoView({ block: 'end' }); });
async function renderLockSettings() {
  const lock = getLock();
  $('lockState').textContent = lock ? 'Privado tiene candado en este teléfono' + (lock.cred ? ', con Face ID / huella.' : '.') + ' Cada quien pone el suyo en su teléfono.'
    : 'Se pide al entrar a Privado por primera vez.';
  $('lockReset').textContent = lock ? 'Cambiar PIN' : 'Crear PIN';
  const can = lock && await bioAvailable();
  $('bioToggle').hidden = !can;
  if (can) $('bioToggle').textContent = lock.cred ? 'Quitar Face ID / huella' : 'Usar Face ID / huella';
}
