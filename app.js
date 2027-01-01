import { SUPABASE_URL, SUPABASE_KEY, TIME_ZONE } from './config.js';
import { QUOTES, MOODS, ORDER, PRIVATE, PINGS, PING_IC, moodIcon } from './data.js';
import * as X from './extras.js';
import * as T from './tools.js';
import * as Y from './cycle.js';
import * as K from './cuidado.js';
import * as H from './hoy.js';
import * as IM from './intimidad.js';
import * as ME_ from './metodo.js';
import { conAviso, APAGADO } from './cambios.js';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  global: { fetch: conAviso((u, o) => fetch(u, o), (b, t) => notify(b, t)) }
});
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// Animación de entrada de un solo uso: se quita la clase para que repintar no vuelva a animar las filas.
const entra = (n, c) => { n.classList.remove(c); void n.offsetWidth; n.classList.add(c); clearTimeout(n['t_' + c]); n['t_' + c] = setTimeout(() => n.classList.remove(c), 800); };
const S = { user: null, me: null, couple: null, members: [], moods: [], activity: [], phrases: [], events: [], streak: 0, channel: null,
  photos: [], moments: [], expenses: [], letters: [], sealed: [], answers: [], plans: [], wishes: [], bought: [], likes: [], v2: true };

// ---------- utilidades ----------
let toastTimer;
function toast(t, ic) { const n = $('toast'); n.replaceChildren(); if (ic) { const s = el('span', 'tIc'); s.innerHTML = '<svg aria-hidden="true"><use href="#' + ic + '"/></svg>'; n.append(s); } n.append(document.createTextNode(t)); n.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => n.classList.remove('show'), 2600); }
function show(id) { for (const s of ['s-loading', 's-error', 's-auth', 's-setup', 's-home']) $(s).hidden = s !== id; $('tabbar').hidden = id !== 's-home'; }
const X_ICON = '<svg aria-hidden="true"><use href="#i-x"/></svg>';
async function busy(btn, fn) { btn.setAttribute('aria-busy', 'true'); try { return await fn(); } finally { btn.removeAttribute('aria-busy'); } }
// Los errores del servidor o del navegador llegan en inglés: se dicen en español y sin detalles técnicos.
const ERR_ES = [
  [/failed to fetch|network|load failed|timeout|offline/i, 'Sin conexión. Revisa tu internet e intenta de nuevo.'],
  [/email not confirmed/i, 'Falta confirmar tu correo: revisa tu bandeja (y spam).'],
  [/invalid login|invalid credentials/i, 'Correo o contraseña incorrectos.'],
  [/already registered|already exists/i, 'Ese correo ya tiene cuenta: usa "Entrar".'],
  [/password should be at least|weak password/i, 'La contraseña debe tener al menos 8 caracteres.'],
  [/invalid email|unable to validate email|invalid format/i, 'Revisa que el correo esté bien escrito.'],
  [/rate limit|too many/i, 'Demasiados intentos. Espera un momento.'],
  [/jwt|session|not authenticated|refresh token/i, 'Tu sesión expiró. Cierra y vuelve a abrir la app.'],
  [/row-level security|permission denied|42501/i, 'No tienes permiso para hacer eso.'],
  [/duplicate key|unique/i, 'Eso ya estaba guardado.'],
  [/does not exist|schema cache|could not find|42P01|42703/i, 'Esta parte aún se está preparando.'],
  [/payload too large|too large|exceeded/i, 'El archivo es muy grande.'],
];
function errText(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  const hit = ERR_ES.find(([r]) => r.test(m));
  if (hit) return hit[1];
  // Los mensajes propios ya vienen en español; si se ve inglés, se da uno genérico.
  return /\b(the|is|not|failed|invalid|unable)\b/i.test(m) ? 'Algo salió mal. Intenta de nuevo.' : m.replace(/^.*?:\s*/, '') || 'Algo salió mal';
}
const today0 = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const parseDay = s => { const p = String(s).slice(0, 10).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
const daysTo = d => Math.round((d - today0()) / 864e5);
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
const fmtDay = d => d.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
function ago(ts) {
  const m = Math.max(0, Math.round((Date.now() - new Date(ts)) / 60000));
  if (m < 1) return 'ahora'; if (m < 60) return 'hace ' + m + ' min';
  const h = Math.round(m / 60); if (h < 24) return 'hace ' + h + ' h';
  return 'hace ' + Math.round(h / 24) + ' d';
}
function addMonths(d, n) { const r = new Date(d); const day = r.getDate(); r.setDate(1); r.setMonth(r.getMonth() + n); r.setDate(Math.min(day, new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate())); return r; }
function diff(a, b) { let months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); let m = addMonths(a, months); if (m > b) { months--; m = addMonths(a, months); } return { y: Math.floor(months / 12), mo: months % 12, d: Math.round((b - m) / 864e5) }; }
const partner = () => S.members.find(m => m.user_id !== S.user.id) || null;
const nameOf = uid => (S.members.find(m => m.user_id === uid) || {}).name || 'Alguien';

// ---------- sesión ----------
let authMode = 'in';
document.querySelectorAll('#authForm .seg button').forEach(b => b.onclick = () => {
  authMode = b.dataset.mode;
  document.querySelectorAll('#authForm .seg button').forEach(x => x.setAttribute('aria-selected', x === b));
  $('authBtn').textContent = authMode === 'in' ? 'Entrar' : 'Crear cuenta';
  $('pass').autocomplete = authMode === 'in' ? 'current-password' : 'new-password';
  $('authMsg').textContent = authMode === 'up' ? 'Mínimo 8 caracteres.' : '';
  $('forgotPass').hidden = authMode === 'up';
});
$('authForm').onsubmit = async e => {
  e.preventDefault();
  const email = $('email').value.trim(), password = $('pass').value;
  // Al crear cuenta se piden 8 caracteres (lo que dice la ayuda). Al entrar no se revisa: cuentas viejas pueden tener menos.
  if (authMode === 'up' && password.length < 8) { $('authMsg').textContent = 'La contraseña debe tener al menos 8 caracteres.'; return; }
  $('authBtn').disabled = true; $('authMsg').textContent = '';
  try {
    if (authMode === 'up') {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
      if (error) throw error;
      if (!data.session) { $('authMsg').textContent = 'Te mandamos un correo para confirmar. Ábrelo y luego entra aquí.'; return; }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (err) {
    const m = errText(err);
    $('authMsg').textContent = /invalid login/i.test(m) ? 'Correo o contraseña incorrectos.' : /already registered/i.test(m) ? 'Ese correo ya tiene cuenta: usa "Entrar".' : m;
  } finally { $('authBtn').disabled = false; }
};
// Olvidé mi contraseña: Supabase manda un correo con un enlace que regresa a la app y abre "Nueva contraseña".
$('forgotPass').onclick = async () => {
  const email = $('email').value.trim(), b = $('forgotPass');
  if (!email || !$('email').checkValidity()) { $('authMsg').textContent = 'Escribe tu correo arriba y vuelve a tocar "Olvidé mi contraseña".'; $('email').focus(); return; }
  b.disabled = true;
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  $('authMsg').textContent = error ? errText(error) : 'Si ese correo tiene cuenta, te llegó un enlace (revisa también spam). Ábrelo en este teléfono.';
  // Un minuto entre envíos: el plan gratis de Supabase limita los correos por hora.
  setTimeout(() => { b.disabled = false; }, error ? 0 : 60000);
};
$('newPassForm').onsubmit = async e => {
  e.preventDefault();
  const password = $('newPass').value;
  if (password.length < 8) { $('newPassMsg').textContent = 'La contraseña debe tener al menos 8 caracteres.'; return; }
  const { error } = await busy($('newPassForm').querySelector('button'), () => sb.auth.updateUser({ password }));
  if (error) { $('newPassMsg').textContent = errText(error); return; }
  $('newPass').value = ''; $('newPassMsg').textContent = 'Mínimo 8 caracteres.';
  closeSheet(); toast('Contraseña cambiada', 'i-check');
};
async function logout() {
  if (!confirm('¿Cerrar sesión en este teléfono? Dejarán de llegarte avisos aquí.')) return;
  if (S.channel) sb.removeChannel(S.channel);
  // Apaga los avisos de este teléfono para que no sigan llegando sin sesión.
  try {
    const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration();
    const sub = reg && reg.pushManager && await reg.pushManager.getSubscription();
    if (sub) { await sb.from('push_subs').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
  } catch (e) { console.warn('push', e); }
  await limpiarTelefono();
  await sb.auth.signOut(); location.reload();
}
// Al salir (con el botón o porque la sesión se cerró sola) se borran las copias y los hábitos guardados en este teléfono,
// y se apagan sus avisos: en un teléfono compartido no deben quedar a la vista ni seguir llegando.
async function limpiarTelefono() {
  if (S.channel) { sb.removeChannel(S.channel); S.channel = null; }
  Object.keys(localStorage).filter(k => k.startsWith('nosotros-fotos-') || k.startsWith('nos-hoy-visto-') || k.startsWith('nos-portada-') || k === USO_KEY).forEach(k => localStorage.removeItem(k));
  try { const sub = await currentSub(); if (sub) await sub.unsubscribe(); } catch (e) { console.warn('push', e); }
}
$('logout').onclick = logout; $('setupOut').onclick = logout;

// ---------- crear / unirse ----------
document.querySelectorAll('#s-setup .seg button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#s-setup .seg button').forEach(x => x.setAttribute('aria-selected', x === b));
  $('newForm').hidden = b.dataset.setup !== 'new'; $('joinForm').hidden = b.dataset.setup !== 'join'; $('setupMsg').textContent = '';
});
// Con un toque doble, la segunda llamada crearía o uniría otra vez: el botón se apaga mientras espera.
async function enviarSetup(form, fn) {
  const btn = form.querySelector('button[type=submit]');
  if (btn.disabled) return;
  btn.disabled = true; $('setupMsg').textContent = '';
  try { return await fn(); } finally { btn.disabled = false; }
}
$('newForm').onsubmit = e => {
  e.preventDefault();
  if (!$('newStart').value) { $('setupMsg').textContent = 'Pon la fecha en la que empezaron a estar juntos.'; return; }
  return enviarSetup($('newForm'), async () => {
    const { error } = await sb.rpc('create_couple', { p_name: $('newName').value.trim(), p_start: $('newStart').value });
    if (error) { $('setupMsg').textContent = errText(error); return; }
    await boot(); openSheet('settings'); toast('¡Listo! Comparte el código con tu pareja');
  });
};
$('joinForm').onsubmit = e => {
  e.preventDefault();
  return enviarSetup($('joinForm'), async () => {
    const { error } = await sb.rpc('join_couple', { p_code: $('joinCode').value.replace(/[^0-9a-f]/gi, '').toUpperCase(), p_name: $('joinName').value.trim() });
    if (error) { $('setupMsg').textContent = errText(error); return; }
    await boot(); toast('¡Ya están conectados!', 'i-heart');
  });
};

// ---------- carga de datos ----------
async function loadAll() {
  const cid = S.me.couple_id;
  const [c, mem, mo, act, ph, ev, st] = await Promise.all([
    sb.from('couples').select('*').eq('id', cid).single(),
    sb.from('members').select('*').eq('couple_id', cid),
    sb.from('moods').select('*').eq('couple_id', cid),
    sb.from('activity').select('*').eq('couple_id', cid).order('created_at', { ascending: false }).limit(30),
    sb.from('phrases').select('*').eq('couple_id', cid).order('created_at'),
    sb.from('events').select('*').eq('couple_id', cid).order('date'),
    sb.rpc('streak', { tz: TIME_ZONE })
  ]);
  const failed = [c, mem, mo, act, ph, ev].find(r => r.error);
  if (failed) throw failed.error;
  S.couple = c.data; S.members = mem.data || []; S.moods = mo.data || []; S.activity = act.data || [];
  S.phrases = ph.data || []; S.events = ev.data || [];
  // Si la racha falla, se conserva la que ya se mostraba (no se pone 0 por un error de red).
  if (!st.error) S.streak = st.data || 0;
  S.me = S.members.find(m => m.user_id === S.user.id) || S.me;
  await Promise.all([X.load(), T.load(), Y.load(), K.load(), IM.load(), ME_.load()]);
}
let refreshTimer;
// Una sola carga a la vez: si llega otro cambio mientras carga, se vuelve a cargar al terminar (sin pisar datos nuevos con viejos).
let loading = false, loadAgain = false;
function refreshSoon() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    if (loading) { loadAgain = true; return; }
    loading = true;
    try { await loadAll(); renderNow(); } catch { if (navigator.onLine !== false) toast('Sin conexión, reintentando…'); }
    finally { loading = false; if (loadAgain) { loadAgain = false; refreshSoon(); } }
  }, 250);
}
async function subscribe() {
  // La baja del canal anterior va después del await: si dos llamadas se encimaban, cada una quitaba su propio canal y no quedaba ninguno huérfano.
  const { data: { session } } = await sb.auth.getSession();
  if (S.channel) sb.removeChannel(S.channel);
  // Un reintento pendiente ya no hace falta: esta suscripción nueva reemplaza al canal.
  clearTimeout(S.retry);
  if (session) sb.realtime.setAuth(session.access_token);
  const f = 'couple_id=eq.' + S.me.couple_id;
  const ch = sb.channel('pareja-' + S.me.couple_id);
  S.channel = ch;
  // schema13 y schema16 sacaron estas del "en vivo" (al borrar revelaban datos): el ciclo llega por cycle_settings.
  const SIN_VIVO = ['cycle_logs', 'cycle_predictions', 'wish_bought', 'routine_checks'];
  for (const t of ['moods', 'activity', 'phrases', 'events', 'members', ...X.TABLES, ...T.TABLES, ...Y.TABLES, ...K.TABLES, ...IM.TABLES, ...ME_.TABLES].filter(t => !SIN_VIVO.includes(t))) ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: f }, refreshSoon);
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'couples', filter: 'id=eq.' + S.me.couple_id }, refreshSoon);
  ch.subscribe(status => {
    // Un canal ya reemplazado o quitado no debe disparar reconexiones.
    if (S.channel !== ch) return;
    if (status === 'SUBSCRIBED') { rtFails = 0; return; }
    // Si la conexión en vivo se cae (señal, teléfono dormido), se vuelve a conectar y se recargan los datos.
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') resubscribeLater();
  });
}
// Reintento realtime con backoff exponencial: 3 s, 6 s, 12 s… tope 60 s.
let rtFails = 0;
function resubscribeLater() {
  clearTimeout(S.retry);
  // Sin red no tiene caso reintentar: el evento 'online' lo hace en cuanto vuelve la señal.
  if (navigator.onLine === false) return;
  const delay = Math.min(60000, 3000 * 2 ** rtFails); rtFails++;
  S.retry = setTimeout(() => { subscribe(); refreshSoon(); }, delay);
}
addEventListener('online', () => {
  if (S.me && S.couple) { rtFails = 0; clearTimeout(S.retry); subscribe(); refreshSoon(); }
  if (!$('s-error').hidden) boot();
});

// ---------- pintar ----------
function dayNum() { return Math.round((today0() - new Date(2020, 0, 1)) / 864e5); }
function quoteOfDay() {
  const n = dayNum(), custom = S.phrases.map(p => p.text);
  if (custom.length && n % 3 === 0) return custom[Math.floor(n / 3) % custom.length] + ' 💞';
  return QUOTES[n % QUOTES.length];
}
function nextOcc(str, yearly) {
  const d = parseDay(str), t = today0();
  if (!yearly) return d >= t ? d : null;
  let c = new Date(t.getFullYear(), d.getMonth(), d.getDate());
  if (c < t) c = new Date(t.getFullYear() + 1, d.getMonth(), d.getDate());
  return c;
}
// Aniversario y días especiales que vienen (para el inicio y el calendario).
function milestones() {
  const c = [];
  if (!S.couple || !S.couple.start_date) return c;
  const start = parseDay(S.couple.start_date), a = nextOcc(S.couple.start_date, true);
  const n = a.getFullYear() - start.getFullYear();
  if (n > 0) c.push({ name: n === 1 ? 'Primer aniversario' : 'Aniversario n.º ' + n, date: a, rank: 1 });
  const td = Math.round((today0() - start) / 864e5);
  for (const m of [100, 200, 300, 500, 730, 1000, 1500, 2000, 2500, 3000, 3650, 5000, 7500, 10000].filter(m => m >= td).slice(0, 2))
    c.push({ name: m.toLocaleString('es-MX') + ' días juntos', date: new Date(start.getFullYear(), start.getMonth(), start.getDate() + m), rank: 2 });
  return c;
}
function nextEvent() {
  const c = milestones();
  for (const e of S.events) { const o = nextOcc(e.date, e.yearly); if (o) c.push({ name: e.name, date: o, rank: 0 }); }
  c.sort((x, y) => (x.date - y.date) || (x.rank - y.rank));
  return c[0] || null;
}
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let counted = false;
// Los días en total cuentan hacia arriba solo la primera vez que se abre la app.
function countDays(n) {
  const out = $('total'), text = v => v.toLocaleString('es-MX') + ' días en total';
  if (counted || reduceMotion.matches || n < 2) { counted = true; out.textContent = text(n); return; }
  counted = true;
  const t0 = performance.now(), dur = 1100;
  const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4); out.textContent = text(Math.round(n * e)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function renderHero() {
  const p = partner();
  $('names').textContent = p ? S.me.name + ' & ' + p.name : S.me.name;
  const st = S.streak;
  $('streak').hidden = !st; $('streakN').textContent = plural(st, 'día', 'días');
  $('streak').setAttribute('aria-label', 'Racha de ' + plural(st, 'día', 'días'));
  const start = S.couple && S.couple.start_date ? parseDay(S.couple.start_date) : null;
  if (start && start <= today0()) {
    $('since').textContent = 'Juntos desde el ' + fmtDay(start);
    const r = diff(start, today0()), parts = [];
    if (r.y) parts.push(plural(r.y, 'año', 'años'));
    if (r.mo) parts.push(plural(r.mo, 'mes', 'meses'));
    parts.push(plural(r.d, 'día', 'días'));
    $('elapsed').replaceChildren(...parts.flatMap((x, i) => { const [n, u] = x.split(' '); const s = el('small', null, u + (i < parts.length - 1 ? ',' : '')); return [n + '\u00a0', s, i < parts.length - 1 ? ' ' : '']; }));
    countDays(Math.round((today0() - start) / 864e5));
  } else { $('since').textContent = 'Pon su fecha en Ajustes'; $('elapsed').textContent = '—'; $('total').textContent = ''; }
  $('quote').textContent = '“' + quoteOfDay() + '”';
  const ev = nextEvent();
  $('evLine').hidden = !ev;
  if (ev) { const n = daysTo(ev.date); $('evName').textContent = ev.name; $('evWhen').textContent = n === 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días'; }
  else { $('evName').textContent = ''; $('evWhen').textContent = ''; }
}
function moodTile(member, mine) {
  const rec = member && S.moods.find(m => m.user_id === member.user_id);
  const def = rec && MOODS[rec.mood];
  const t = el(mine ? 'button' : 'div', 'mood');
  if (mine) { t.type = 'button'; t.onclick = () => openSheet('mood'); }
  if (!def) {
    t.classList.add('empty');
    t.textContent = mine ? '¿Cómo te sientes? +' : member ? member.name + ' aún no elige ánimo' : 'Esperando a tu pareja';
    return t;
  }
  t.style.backgroundColor = def[1];
  const ic = el('span', 'ic'); ic.innerHTML = moodIcon(rec.mood);
  t.append(ic, el('span', 'nm', mine ? 'Tú' : member.name), el('b', null, def[0]), el('span', 'ago', ago(rec.updated_at)));
  if (mine) t.setAttribute('aria-label', 'Tu ánimo: ' + def[0] + '. Cambiar');
  return t;
}
const lastMood = {};
function renderMoods() {
  const tiles = [moodTile(S.me, true), moodTile(partner(), false)];
  [S.me, partner()].forEach((m, i) => {
    if (!m) return;
    const rec = S.moods.find(x => x.user_id === m.user_id), k = rec ? rec.mood + rec.updated_at : '';
    if (m.user_id in lastMood && lastMood[m.user_id] !== k) tiles[i].classList.add('changed');
    lastMood[m.user_id] = k;
  });
  // Repintar cambia los botones: si el foco estaba en el tuyo (p. ej. al cerrar la hoja), se conserva.
  const conFoco = $('moods').contains(document.activeElement);
  $('moods').replaceChildren(...tiles);
  if (conFoco) tiles[0].focus({ preventScroll: true });
}
// ---------- Lo que más usas: cada teléfono aprende de su dueño (solo se guarda en este teléfono) ----------
const USO_KEY = 'nos-uso', DIA = 864e5;
const uso = (() => { try { return JSON.parse(localStorage.getItem(USO_KEY)) || {}; } catch { return {}; } })();
const franja = (h = new Date().getHours()) => h < 12 ? 'm' : h < 19 ? 't' : 'n';
function usar(key) {
  const a = (uso[key] = uso[key] || []); a.push([Date.now(), franja()]); if (a.length > 40) a.shift();
  try { localStorage.setItem(USO_KEY, JSON.stringify(uso)); } catch {}
}
// Lo reciente pesa más (se olvida en unas semanas) y lo que usas a esta hora del día, un poco más.
const puntos = (key, base) => base + (uso[key] || []).reduce((s, [t, f]) => s + Math.exp(-(Date.now() - t) / (21 * DIA)) * (f === franja() ? 1.6 : 1), 0);
const top = (keys, base, n) => keys.map((k, i) => [k, puntos(k, base(k)) - i * 1e-3]).sort((x, y) => y[1] - x[1]).slice(0, n).map(x => x[0]);
// El orden se decide al abrir la app y no cambia justo después de tocar algo, para que nada se mueva bajo el dedo.
let ordenToques = null, ordenAccesos = null, ordenHora = 0;
const toca = () => { if (Date.now() - ordenHora > 10 * 60e3 && Date.now() - lastPing > 60e3) { ordenToques = ordenAccesos = null; ordenHora = Date.now(); } };
document.addEventListener('visibilitychange', () => { if (!document.hidden) { toca(); renderPings(); renderAccesos(); } });
// Cuenta cada vez que entras a una sección, venga de donde venga (Más, accesos, el corazón, Planes…).
document.addEventListener('click', e => {
  const b = e.target.closest('[data-plan],[data-go],#planSeg [data-pane]'); if (!b) return;
  usar(b.dataset.plan ? 'plan:' + b.dataset.plan : b.dataset.go ? 'go:' + b.dataset.go : 'plan:' + b.dataset.pane);
}, true);

const pingIcon = id => { const s = el('span', 'pingIc'); s.innerHTML = '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'; return s; };
function renderPings() {
  const btn = k => { const label = PINGS[k][1], b = el('button', 'ping'); b.type = 'button'; b.append(pingIcon(PING_IC[k] || 'i-heart'), document.createTextNode(label)); b.onclick = () => { sendPing(k, b); if (b.closest('.sheet')) closeSheet(); }; return b; };
  if (!ordenToques) {
    const saludo = { m: 'dias', t: 'pienso', n: 'noches' }[franja()];
    ordenToques = top(Object.keys(PINGS).map(k => 'ping:' + k), k => k === 'ping:' + saludo ? 2.5 : k === 'ping:abrazo' ? 2 : k === 'ping:beso' ? 1.8 : 0, 3).map(k => k.replace('ping:', ''));
  }
  const box = $('pings'); box.replaceChildren(...ordenToques.map(btn));
  const all = el('button', 'ping pingAll'); all.type = 'button'; all.append(pingIcon('i-more'), document.createTextNode('Todos')); all.onclick = () => openSheet('pings');
  box.append(all);
  $('pingAll').replaceChildren(...Object.keys(PINGS).map(btn));
}
function renderAccesos() {
  const nav = document.querySelector('.accesos'); if (!nav) return;
  const rows = [...document.querySelectorAll('#v-more nav.menu:not(.hubApp) button')].filter(b => !b.hidden && (b.dataset.open || b.dataset.plan || b.dataset.go))
    .filter(b => !(b.dataset.open === 'vales' && $('valesHome') && !$('valesHome').hidden)); // ya está en la tarjeta de hoy
  const keyOf = b => b.dataset.open ? 'open:' + b.dataset.open : b.dataset.plan ? 'plan:' + b.dataset.plan : 'go:' + b.dataset.go;
  const byKey = new Map(rows.map(b => [keyOf(b), b]));
  if (!ordenAccesos || ordenAccesos.some(k => !byKey.has(k))) {
    const base = { 'plan:shop': 0.6, 'open:money': 0.5, 'open:vales': 0.4 }; // solo para el primer día: lo que uses los rebasa pronto
    ordenAccesos = top([...byKey.keys()], k => base[k] || 0, 3);
  }
  const want = ordenAccesos.join(); if (nav.dataset.k === want) return; nav.dataset.k = want;
  nav.replaceChildren(...ordenAccesos.map((k, i) => {
    const r = byKey.get(k), b = el('button', 'acc acc-' + ['rosa', 'ambar', 'violeta'][i]); b.type = 'button';
    for (const a of ['open', 'plan', 'go']) if (r.dataset[a]) b.dataset[a] = r.dataset[a];
    const ic = r.querySelector('svg'); if (ic) b.append(ic.cloneNode(true));
    b.append(el('span', null, (r.querySelector('span') || r).textContent.trim()));
    return b;
  }));
}
const seenAct = new Set();
let feedReady = false;
function renderFeed() {
  const ul = $('feed'); ul.replaceChildren();
  const items = S.activity.slice(0, 3);
  if (!items.length) { ul.append(el('li', null, 'Aquí aparecerán sus ánimos y toques.')); return; }
  for (const a of items) {
    const li = el('li'), dot = el('span', 'dot'), who = a.user_id === S.user.id ? 'Tú' : nameOf(a.user_id);
    let text;
    if (a.kind === 'mood' && MOODS[a.value]) { dot.style.background = MOODS[a.value][1]; dot.innerHTML = moodIcon(a.value); text = who + ': ' + MOODS[a.value][0]; }
    else if (a.kind === 'ping' && PINGS[a.value]) { dot.classList.add('dotToque'); dot.innerHTML = '<svg aria-hidden="true"><use href="#' + (PING_IC[a.value] || 'i-heart') + '"/></svg>'; text = who + ': ' + PINGS[a.value][1]; }
    else continue;
    li.append(dot, el('span', 't', text), el('small', null, ago(a.created_at)));
    if (feedReady && !seenAct.has(a.id)) li.classList.add('new');
    seenAct.add(a.id);
    ul.append(li);
  }
  feedReady = true;
}
function renderPhrases() {
  const ul = $('phraseList'); ul.replaceChildren();
  if (!S.phrases.length) { ul.append(el('li', null, 'Aún no hay frases suyas.')); return; }
  for (const p of S.phrases.slice().reverse()) {
    const li = el('li'), box = el('div', null, p.text), x = el('button'); x.innerHTML = X_ICON;
    box.append(el('small', null, nameOf(p.user_id)));
    x.type = 'button'; x.setAttribute('aria-label', 'Borrar frase');
    x.onclick = async () => { if (!confirm('¿Borrar esta frase?')) return; const { error } = await sb.from('phrases').delete().eq('id', p.id); if (error) toast(errText(error)); else refreshSoon(); };
    li.append(box, x); ul.append(li);
  }
}
function renderEvents() {
  const ul = $('eventList'); ul.replaceChildren();
  if (!S.events.length) $('evAdd').open = true;
  if (!S.events.length) { ul.append(el('li', null, 'Aún no agregan fechas.')); return; }
  for (const e of S.events) {
    const li = el('li'), box = el('div', null, e.name), x = el('button'); x.innerHTML = X_ICON;
    box.append(el('small', null, fmtDay(parseDay(e.date)) + (e.yearly ? ' · cada año' : '')));
    x.type = 'button'; x.setAttribute('aria-label', 'Borrar ' + e.name);
    x.onclick = async () => { if (!confirm('¿Borrar "' + e.name + '"?')) return; const { error } = await sb.from('events').delete().eq('id', e.id); if (error) toast(errText(error)); else refreshSoon(); };
    li.append(box, x); ul.append(li);
  }
}
function renderSettings() {
  $('myName').value = S.me.name;
  $('startIn').value = S.couple && S.couple.start_date || '';
  $('code').textContent = S.couple ? S.couple.code : '';
  $('inviteBox').hidden = S.members.length >= 2;
  renderPushState();
}
function renderAll() { renderHero(); renderMoods(); renderFeed(); renderPhrases(); renderEvents(); renderSettings(); renderPicker(); renderInicioNuevo(); X.render(); T.render(); Y.render(); IM.render(); ME_.render(); K.render(); renderAccesos(); H.render(); } // accesos otra vez: la tarjeta de vales se llena en K.render y no se repite ahí

// ---------- selector de ánimo ----------
function buildPicker() {
  const grid = $('moodGrid'); let cur = null;
  for (const k of ORDER) {
    if (k[0] === '#') {
      const det = el('details', 'secBox'), sum = el('summary', null, k.slice(1)); cur = el('div', 'sec');
      if (k === ORDER[0]) det.open = true;
      det.append(sum, cur); grid.append(det); continue;
    }
    const b = el('button', 'pick'); b.type = 'button'; b.dataset.k = k; b.style.backgroundColor = MOODS[k][1];
    const ic = el('span', 'ic'); ic.innerHTML = moodIcon(k);
    b.append(ic, el('span', null, MOODS[k][0]));
    b.onclick = () => setMood(k);
    cur.append(b);
  }
}
function renderPicker() {
  const mine = S.moods.find(m => m.user_id === S.user.id);
  document.querySelectorAll('.pick').forEach(b => b.setAttribute('aria-pressed', !!mine && mine.mood === b.dataset.k));
}

// ---------- acciones ----------
async function notify(body, tag) {
  try { await sb.functions.invoke('notify', { body: { body, tag } }); } catch { /* sin notificación, la app sigue */ }
}
let savingMood = false;
async function setMood(k) {
  if (savingMood) return;
  savingMood = true; document.querySelectorAll('.pick').forEach(b => { b.disabled = true; });
  if (navigator.vibrate) navigator.vibrate(8);
  const now = new Date().toISOString();
  const { error } = await sb.from('moods').upsert({ user_id: S.user.id, couple_id: S.me.couple_id, mood: k, updated_at: now });
  savingMood = false; document.querySelectorAll('.pick').forEach(b => { b.disabled = false; });
  if (error) { toast(errText(error)); return; }
  await sb.from('activity').insert({ couple_id: S.me.couple_id, user_id: S.user.id, kind: 'mood', value: k });
  closeSheet(); toast('Ánimo: ' + MOODS[k][0], 'i-mood'); refreshSoon();
  // El aviso de "Entre tú y yo" no dice de qué sección es: se ve en la pantalla bloqueada.
  notify(PRIVATE.has(k) ? 'Te mandó algo 💌' : 'Cambió su ánimo 💭', 'mood');
}
// Tres emojis suben desde el botón: confirma que el toque salió.
function burst(btn, emoji) {
  if (reduceMotion.matches) return;
  const r = btn.getBoundingClientRect();
  [[-18, 0, .8], [0, 70, 1.1], [18, 140, .9]].forEach(([dx, delay, sc]) => {
    const s = el('span', 'fly', emoji);
    s.style.left = (r.left + r.width / 2) + 'px'; s.style.top = (r.top + 8) + 'px';
    document.body.append(s);
    s.animate([
      { transform: 'translate(-50%, 0) scale(.6)', opacity: 0 },
      { transform: `translate(calc(-50% + ${dx * .4}px), -28px) scale(${sc})`, opacity: 1, offset: .25 },
      { transform: `translate(calc(-50% + ${dx}px), -110px) scale(${sc * .9})`, opacity: 0 }
    ], { duration: 950, delay, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }).onfinish = () => s.remove();
  });
}
let lastPing = 0;
async function sendPing(k, btn) {
  if (Date.now() - lastPing < 3000) { toast('Espera un momento'); return; }
  lastPing = Date.now(); btn.disabled = true;
  const { error } = await sb.from('activity').insert({ couple_id: S.me.couple_id, user_id: S.user.id, kind: 'ping', value: k });
  btn.disabled = false;
  if (error) { toast(errText(error)); return; }
  if (navigator.vibrate) navigator.vibrate(8);
  btn.classList.add('sent'); setTimeout(() => btn.classList.remove('sent'), 900);
  burst(btn, PINGS[k][0]);
  toast('Enviado: ' + PINGS[k][1], PING_IC[k] || 'i-heart'); refreshSoon(); usar('ping:' + k);
  notify(PINGS[k][2], 'ping-' + k);
}
$('phraseForm').onsubmit = async e => {
  e.preventDefault();
  const text = $('phraseText').value.trim(); if (!text) return;
  const { error } = await busy(e.submitter || $('phraseForm').querySelector('button'), () => sb.from('phrases').insert({ couple_id: S.me.couple_id, user_id: S.user.id, text }));
  if (error) { toast(errText(error)); return; }
  $('phraseText').value = ''; toast('Frase guardada', 'i-heart'); refreshSoon();
};
$('eventForm').onsubmit = async e => {
  e.preventDefault();
  const name = $('evNameIn').value.trim(), date = $('evDateIn').value;
  // Sin nombre o sin fecha la base de datos rechaza la fila con un error poco claro.
  if (!name || !date) { toast('Escribe el nombre y la fecha'); return; }
  const { error } = await busy($('eventForm').querySelector('button'), () => sb.from('events').insert({ couple_id: S.me.couple_id, user_id: S.user.id, name, date, yearly: $('evYearly').checked }));
  if (error) { toast(errText(error)); return; }
  $('evNameIn').value = ''; $('evDateIn').value = ''; toast('Fecha guardada', 'i-cal'); refreshSoon();
};
$('setForm').onsubmit = async e => {
  e.preventDefault();
  const btn = $('setForm').querySelector('button');
  const nombre = $('myName').value.trim();
  if (!nombre) { toast('Escribe tu nombre'); return; }
  // Una fecha vacía se guarda como null; mandar '' hace que la base la rechace.
  const [r1, r2] = await busy(btn, () => Promise.all([
    sb.from('members').update({ name: nombre }).eq('user_id', S.user.id),
    sb.from('couples').update({ start_date: $('startIn').value || null }).eq('id', S.me.couple_id)]));
  const err = r1.error || r2.error;
  if (err) { toast(errText(err)); return; }
  toast('Guardado', 'i-check'); refreshSoon();
};

// ---------- render diferido ----------
// Con un campo enfocado o texto sin guardar en una hoja abierta no se repinta: los datos sí se cargan,
// y el render espera a que el campo pierda el foco o a que se cierre la hoja.
let renderPending = false;
function editing() {
  const a = document.activeElement;
  // Casillas y opciones no tienen texto a medias; un campo fijo sin texto pendiente (vacío tras Enter) tampoco detiene el repintado.
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio' && !(a.dataset.fijo && !(a.dataset.typed && a.value.trim()))) return true;
  if (ov.hidden) return false;
  // Solo cuenta lo que la persona escribió (no lo que llenó el código, como el nombre en Ajustes).
  // Los campos fijos (data-fijo) no se borran al repintar, así que no detienen el repintado: si no, tras escribir algo
  // y tocar un botón de la lista (Ya fuimos, Quitar…) no se veía el cambio.
  return [...sheet.querySelectorAll('[data-typed]:not([data-fijo])')].some(i => i.value.trim() !== '');
}
function renderNow() { if (editing()) { renderPending = true; return; } renderPending = false; renderAll(); }
function flushRender() { if (renderPending && !editing()) { renderPending = false; renderAll(); } }
document.addEventListener('focusout', () => setTimeout(flushRender, 50));

// ---------- hojas ----------
const TITLES = { mood: '¿Cómo te sientes?', phrases: 'Sus frases', events: 'Nuestras fechas', settings: 'Ajustes',
  memAdd: 'Agregar recuerdo', photoAdd: 'Nueva foto', photo: 'Foto', moment: 'Nuevo momento', write: 'Escribir carta', read: 'Carta',
  done: '¡Lo hicieron!', wish: 'Nuevo deseo', calendar: 'Calendario', pin: 'Privado',
  meet: 'Próxima vez que nos vemos', newpass: 'Nueva contraseña', shop: 'Lista compartida', money: 'Cuentas', cycle: 'Ciclo',
  manual: 'Manual de uso', checkin: 'Check-in semanal', pings: 'Mandar un toque', likes: 'Lo que nos gusta', hoy: 'Hoy' };
// Hoja inferior: entra desde abajo y se cierra tocando fuera, con la X o deslizando hacia abajo.
const ov = $('overlay'), sheet = $('sheet');
sheet.addEventListener('input', e => { if (e.target.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea')) e.target.dataset.typed = '1'; });
sheet.addEventListener('submit', e => setTimeout(() => e.target.querySelectorAll('[data-typed]').forEach(i => { if (!i.value.trim()) delete i.dataset.typed; }), 0));
// Formularios y elecciones cortas suben desde abajo; todo lo demás es pantalla completa con "regresar".
const SHEET_ONLY = new Set(['newpass', 'hoy', 'pings', 'mood', 'write', 'memAdd', 'photoAdd', 'moment', 'done', 'wish', 'pin']);
const pushed = { sheet: false }; let ignorePop = false;
let lastFocus = null, closeTimer = null;
function openSheet(name, title) {
  // "Próxima vez" vive arriba de Fechas importantes: se abre esa hoja y se va directo a la sección.
  if (name === 'meet') { openSheet('events'); return; } // la sección ya está hasta arriba
  if (!SHEET_ONLY.has(name)) usar('open:' + name);
  if (name === 'private') { X.openPrivate(); return; }
  $('sheetTitle').textContent = title || TITLES[name];
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === 'p-' + name));
  entra($('p-' + name), 'fresh');
  const full = !SHEET_ONLY.has(name);
  if (full !== sheet.classList.contains('full') && !ov.hidden) { ov.classList.remove('open'); ov.hidden = true; }
  sheet.classList.toggle('full', full);
  $('closeSheet').innerHTML = full ? '<svg aria-hidden="true"><use href="#i-back"/></svg>' : X_ICON;
  $('closeSheet').setAttribute('aria-label', full ? 'Regresar' : 'Cerrar');
  if (!pushed.sheet) { history.pushState({ nos: 'sheet' }, ''); pushed.sheet = true; }
  if (name === 'settings') renderSettings();
  clearTimeout(closeTimer);
  // Si se abre desde otra hoja, se conserva a dónde regresar el foco al final.
  if (!sheet.contains(document.activeElement)) lastFocus = document.activeElement;
  $('s-home').inert = true; $('tabbar').inert = true; // el lector de pantalla y el teclado no se van a la página de atrás
  sheet.style.transform = ''; ov.style.removeProperty('--shade');
  if (ov.hidden) { ov.hidden = false; sheet.scrollTop = 0; void sheet.offsetHeight; }
  ov.classList.add('open');
  sheet.focus({ preventScroll: true });
}
function closeSheet(e) {
  if (ov.hidden) return;
  if (pushed.sheet) { pushed.sheet = false; if (e !== true && history.state && history.state.nos === 'sheet') { ignorePop = true; history.back(); } }
  ov.classList.remove('open', 'dragging');
  $('s-home').inert = false; $('tabbar').inert = false;
  sheet.style.transform = ''; ov.style.removeProperty('--shade');
  clearTimeout(closeTimer);
  sheet.querySelectorAll('[data-typed]').forEach(i => delete i.dataset.typed);
  closeTimer = setTimeout(() => { ov.hidden = true; X.sheetClosed(); flushRender(); }, 520);
  // Si mientras tanto se repintó tu ánimo, el foco vuelve a la ficha nueva.
  if (lastFocus && !lastFocus.isConnected && lastFocus.classList.contains('mood')) lastFocus = $('moods').querySelector('button');
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
}
// Arrastre: mientras el dedo está abajo, la hoja sigue al dedo 1:1; al soltar se cierra por distancia o por velocidad.
(() => {
  const grab = $('grab');
  let y0 = 0, dy = 0, h = 1, samples = [], active = false;
  grab.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || sheet.classList.contains('full')) return;
    active = true; y0 = e.clientY; dy = 0; h = sheet.offsetHeight; samples = [[e.timeStamp, e.clientY]];
    grab.setPointerCapture(e.pointerId); ov.classList.add('dragging');
  });
  grab.addEventListener('pointermove', e => {
    if (!active) return;
    const raw = e.clientY - y0;
    dy = raw >= 0 ? raw : -Math.sqrt(-raw) * 2; // resistencia al jalar hacia arriba
    sheet.style.transform = 'translateY(' + dy + 'px)';
    ov.style.setProperty('--shade', String(Math.max(0, 1 - Math.max(0, dy) / h)));
    samples.push([e.timeStamp, e.clientY]); if (samples.length > 6) samples.shift();
  });
  const end = () => {
    if (!active) return; active = false;
    ov.classList.remove('dragging');
    const [t1, y1] = samples[0], [t2, y2] = samples[samples.length - 1];
    const v = t2 > t1 ? (y2 - y1) / (t2 - t1) : 0; // px por ms
    if (dy > h * 0.35 || (v > 0.5 && dy > 10)) { sheet.style.transform = 'translateY(100%)'; ov.style.setProperty('--shade', '0'); closeSheet(); }
    else { sheet.style.transform = ''; ov.style.removeProperty('--shade'); }
  };
  grab.addEventListener('pointerup', end);
  grab.addEventListener('pointercancel', end);
})();
// Los desplegables solo animan cuando los abre la persona (no cuando la pantalla se repinta).
document.addEventListener('click', e => { const s = e.target.closest('summary'); if (s && !s.parentElement.open) entra(s.parentElement, 'opening'); });
// Atrás de Android desde Ciclo, Recuerdos, Planes o Más regresa a Inicio en vez de cerrar la app.
let tabPushed = false;
const go = (v, fromPop) => {
  if (!fromPop && v !== 'home' && !tabPushed) { history.pushState({ nos: 'tab' }, ''); tabPushed = true; }
  else if (!fromPop && v === 'home' && tabPushed && history.state && history.state.nos === 'tab') { tabPushed = false; ignorePop = true; history.back(); }
  X.showView(v); if (v === 'cycle') Y.opened();
};
document.querySelectorAll('#tabbar button').forEach(b => b.onclick = () => go(b.dataset.view));
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
// Accesos a una parte de Planes (Lista, Fechas) desde Inicio o Más.
document.addEventListener('click', e => { const b = e.target.closest('[data-plan]'); if (!b) return; go('plans'); const t = document.querySelector('#planSeg [data-pane="' + b.dataset.plan + '"]'); if (t) t.click(); });
// Más: tarjetas que abren su propia pantalla; Atrás (botón o el de Android) regresa.
let hubOpen = null;
function openHub(k) {
  document.querySelector('.hubHome').hidden = true;
  document.querySelectorAll('.hub').forEach(h => { const on = h.id === 'hub-' + k; h.hidden = !on; if (on) entra(h, 'enter'); });
  hubOpen = k; window.scrollTo(0, 0); history.pushState({ nos: 'hub' }, '');
}
function closeHub(fromPop) {
  if (!hubOpen) return;
  document.querySelectorAll('.hub').forEach(h => { h.hidden = true; });
  const home = document.querySelector('.hubHome'); home.hidden = false; entra(home, 'enter');
  hubOpen = null; window.scrollTo(0, 0);
  if (!fromPop && history.state && history.state.nos === 'hub') { ignorePop = true; history.back(); }
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-hub]'); if (t) { openHub(t.dataset.hub); return; }
  if (e.target.closest('[data-hubback]')) closeHub();
});
document.querySelector('#tabbar [data-view=more]').addEventListener('click', () => { if (hubOpen && !$('v-more').hidden) closeHub(); });
addEventListener('popstate', () => {
  if (ignorePop) { ignorePop = false; return; }
  if (pushed.sheet && !ov.hidden) { pushed.sheet = false; closeSheet(true); return; }
  if (hubOpen) { closeHub(true); return; }
  if ($('v-home').hidden && S.me) { tabPushed = false; go('home', true); }
});
document.addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) openSheet(b.dataset.open); });
$('closeSheet').onclick = closeSheet;
ov.addEventListener('click', e => { if (e.target === ov) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

// ---------- notificaciones ----------
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let swReg = null;
async function currentSub() { return swReg ? swReg.pushManager.getSubscription() : null; }
async function renderPushState() {
  const state = $('pushState'), btn = $('pushBtn');
  btn.hidden = false;
  if (isIOS && !standalone) { state.textContent = 'En iPhone primero agrega la app a tu pantalla de inicio: en Safari toca Compartir → "Agregar a inicio", y ábrela desde ahí.'; btn.hidden = true; return; }
  if (!pushSupported) { state.textContent = 'Este navegador no puede recibir notificaciones.'; btn.hidden = true; return; }
  if (Notification.permission === 'denied') { state.textContent = 'Las notificaciones están bloqueadas. Actívalas en los ajustes del teléfono para esta app.'; btn.hidden = true; return; }
  const sub = await currentSub();
  state.textContent = sub ? 'Activadas en este teléfono. Si dejan de llegar, toca "Reconectar".' : 'Te avisa cuando tu pareja te escriba, te mande un toque o haya algo nuevo. Los avisos no muestran nada privado.';
  btn.textContent = sub ? 'Reconectar' : 'Activar notificaciones';
  let off = $('pushOff');
  if (!off) { off = el('button', 'link', 'Desactivar en este teléfono'); off.type = 'button'; off.id = 'pushOff'; off.onclick = disablePush; btn.after(off); }
  off.hidden = !sub;
  // Si el teléfono tiene suscripción pero el servidor ya no la tiene, se vuelve a guardar sola.
  if (sub && S.me) {
    const j = sub.toJSON();
    // Sin await, el upsert de adentro nunca se mandaba: supabase solo envía la consulta al esperarla.
    sb.from('push_subs').select('endpoint,user_id').eq('endpoint', j.endpoint).maybeSingle().then(async ({ data, error }) => {
      if (!error && !data) await sb.from('push_subs').upsert({ endpoint: j.endpoint, user_id: S.user.id, couple_id: S.me.couple_id, p256dh: j.keys.p256dh, auth: j.keys.auth });
      // Este teléfono quedó con los avisos de la otra cuenta: se apagan y esta persona los activa para sí.
      else if (!error && data.user_id && data.user_id !== S.user.id) { await sub.unsubscribe(); renderPushState(); renderPushNudge(); }
    });
  }
}
async function disablePush() {
  try {
    const sub = await currentSub();
    if (sub) { await sb.from('push_subs').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
    toast('Avisos desactivados en este teléfono');
  } catch (err) { toast(errText(err)); }
  renderPushState(); renderPushNudge();
}
function b64ToBytes(s) { const p = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
// Activar avisos: lo usan Ajustes y la tarjeta de Inicio. Pide permiso dentro del toque, como exige iOS.
async function enablePush() {
  try {
    // Si el service worker aún no terminó de registrarse, el error en inglés del navegador llegaba tal cual al toast.
    if (!swReg) throw new Error('Las notificaciones aún se están preparando. Intenta de nuevo en un momento.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { renderPushState(); renderPushNudge(); return; }
    const { data, error } = await sb.functions.invoke('notify', { method: 'GET' });
    if (error || !data || !data.publicKey) throw new Error('Las notificaciones aún no están configuradas en el servidor.');
    let sub = await currentSub();
    if (sub) await sub.unsubscribe();
    sub = await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(data.publicKey) });
    const j = sub.toJSON();
    const { error: e2 } = await sb.from('push_subs').upsert({ endpoint: j.endpoint, user_id: S.user.id, couple_id: S.me.couple_id, p256dh: j.keys.p256dh, auth: j.keys.auth });
    if (e2) throw e2;
    toast('Notificaciones activadas', 'i-bell');
  } catch (err) { toast(errText(err)); }
  renderPushState(); renderPushNudge();
}
$('pushBtn').onclick = enablePush;

// ---------- Inicio: invitación, aviso de notificaciones (C1, C2) ----------
// Con una sola persona, la invitación va arriba con el código. Compartir usa la hoja nativa; si no existe, copia.
function renderInvite() {
  const solo = !!S.couple && !!S.couple.code && S.members.length < 2;
  $('inviteHome').hidden = !solo;
  if (!solo) return;
  const c = S.couple.code, h = Math.ceil(c.length / 2);
  $('inviteCode').replaceChildren(document.createTextNode(c.slice(0, h)), el('i', null, '–'), document.createTextNode(c.slice(h)));
  $('inviteShare').textContent = navigator.share ? 'Compartir código' : 'Copiar código';
}
async function shareCode() {
  const c = S.couple && S.couple.code; if (!c) return;
  if (navigator.share) {
    try { await navigator.share({ title: 'Nosotros', text: 'Únete a Nosotros conmigo. Código: ' + c, url: location.origin + location.pathname }); return; }
    catch (err) { if (err && err.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(c); toast('Código copiado', 'i-heart'); }
  catch { toast('Tu código es ' + c); }
}
$('inviteShare').onclick = shareCode;
$('codeShare').onclick = shareCode;
// Descartable para siempre: se guarda en este teléfono.
const PUSH_LATER = 'nosotros-push-ahora-no';
function pushDismissed() { try { return localStorage.getItem(PUSH_LATER) === '1'; } catch { return false; } }
async function renderPushNudge() {
  const box = $('pushHome');
  const posible = !!swReg && pushSupported && !(isIOS && !standalone) && Notification.permission !== 'denied';
  if (!posible || S.members.length < 2 || pushDismissed()) { box.hidden = true; return; }
  const sub = await currentSub();
  box.hidden = !!sub;
}
$('pushHomeOn').onclick = enablePush;
$('pushHomeLater').onclick = () => { try { localStorage.setItem(PUSH_LATER, '1'); } catch { /* sin almacenamiento, solo se oculta esta vez */ } renderPushNudge(); };
function renderInicioNuevo() { renderInvite(); renderPushNudge(); renderAccesos(); }

// ---------- arranque ----------
// attempt: reintentos automáticos cortos (1.5 s y 3 s) si falla la red; luego queda el botón "Reintentar".
// Si la red no contesta en 15 s, se trata como fallo (antes se quedaba cargando sin fin).
const withTimeout = (p, ms = 15000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
async function boot(attempt = 0) {
  show('s-loading');
  let session;
  try { ({ data: { session } } = await withTimeout(sb.auth.getSession())); } catch { return bootFailed(attempt); }
  // Sin señal y con la sesión vencida no se manda a "Entrar": se espera a que vuelva el internet.
  if (!session && navigator.onLine === false && localStorage.getItem('nos-tuvo-sesion')) return bootFailed(2);
  S.user = session ? session.user : null;
  if (!S.user) { localStorage.removeItem('nos-tuvo-sesion'); show('s-auth'); return; }
  localStorage.setItem('nos-tuvo-sesion', '1');
  let me, error;
  try { ({ data: me, error } = await withTimeout(sb.from('members').select('*').eq('user_id', S.user.id).maybeSingle())); } catch { return bootFailed(attempt); }
  if (error) return bootFailed(attempt);
  if (!me) { show('s-setup'); return; }
  S.me = me;
  try { await withTimeout(loadAll(), 25000); } catch { return bootFailed(attempt); }
  renderAll(); show('s-home'); intro(); subscribe(); X.afterBoot();
}
function bootFailed(attempt) {
  if (attempt < 2 && navigator.onLine !== false) { setTimeout(() => boot(attempt + 1), 1500 * (attempt + 1)); return; }
  $('errorText').textContent = navigator.onLine === false
    ? 'Sin conexión. Cuando vuelva el internet, la app se reconecta sola.'
    : 'Revisa tu internet e inténtalo otra vez.';
  show('s-error');
}
// Al abrir la app, las tarjetas del inicio entran una tras otra.
let introDone = false;
function intro() {
  X.placePill();
  if (introDone || reduceMotion.matches) return;
  introDone = true; // la entrada de las tarjetas la hace movimiento.js (con rebote y al bajar)
}
$('retry').onclick = () => boot();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => { swReg = r; renderPushNudge(); }).catch(() => {});
buildPicker(); renderPings();
const CTX = { TITLES, sb, S, $, el, toast, busy, errText, openSheet, closeSheet, notify, refreshSoon, nameOf, partner, parseDay, fmtDay, today0, daysTo, plural, ago, X_ICON, nextOcc, milestones, showView: v => go(v), placePill: () => X.placePill() };
X.setup(CTX); T.setup(CTX); Y.setup(CTX); K.setup(CTX); H.setup(CTX); IM.setup(CTX); ME_.setup(CTX);
// Fijos: los campos que ya existen al arrancar (los de Ajustes no, porque el repintado los rellena).
document.querySelectorAll('#sheet .panel:not(#p-settings) :is(input, textarea), #shopText').forEach(i => { i.dataset.fijo = '1'; });
// Supabase repite SIGNED_IN al volver a la app; solo se arranca de nuevo si cambió la persona (antes recargaba todo con spinner).
sb.auth.onAuthStateChange((ev, session) => {
  if (ev === 'SIGNED_OUT') limpiarTelefono().finally(boot);
  else if (ev === 'SIGNED_IN' && (!S.user || !session || session.user.id !== S.user.id)) boot();
  // Llegó desde el enlace del correo: se pide la contraseña nueva en cuanto termina de cargar.
  else if (ev === 'PASSWORD_RECOVERY') { const t = setInterval(() => { if (S.me || !$('s-setup').hidden) { clearInterval(t); openSheet('newpass'); } }, 200); setTimeout(() => clearInterval(t), 20000); }
});
boot();
// Tocar una notificación abre la sección de la que habla (el tag del aviso dice cuál).
const DESTINO = { carta: ['memories', 'letters'], nota: ['memories', 'letters'], 'carta-abierta': ['memories', 'letters'], foto: ['memories', 'album'],
  privado: ['open', 'private'], ciclo: ['cycle'], cuentas: ['open', 'money'], 'nos-vemos': ['plan', 'fechas'], vale: ['open', 'vales'],
  'me-gusta': ['open', 'likes'], voz: ['open', 'voz'], pregunta: ['home'], mood: ['home'] };
function abrirDestino(tag) {
  if (!tag || !S.me) return;
  // hasOwn: un tag como "constructor" o "toString" no debe tomar propiedades heredadas del objeto.
  const d = (Object.hasOwn(DESTINO, tag) ? DESTINO[tag] : null) || (tag.startsWith('ping') ? ['home'] : null); if (!d) return;
  if (d[0] === 'open') { if (document.querySelector('[data-open="' + d[1] + '"]') || d[1] === 'private') openSheet(d[1]); }
  else if (d[0] === 'plan') { go('plans'); const t = document.querySelector('#planSeg [data-pane="' + d[1] + '"]'); if (t) t.click(); }
  else { if (d[0] === 'cycle') Y.irCiclo(); go(d[0]); if (d[1]) { const t = document.querySelector('#memSeg [data-pane="' + d[1] + '"]'); if (t) t.click(); } }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && 'abrir' in e.data) setTimeout(() => abrirDestino(e.data.abrir), 300); });
// Un hash mal escrito (p. ej. "%E0") hace que decodeURIComponent lance error y se caiga todo el módulo.
// El enlace del correo (recuperar contraseña o confirmar cuenta) trae su propio hash: no es el de un aviso.
const hashCrudo = location.hash.slice(1), hashAuth = /(^|&)(access_token|error|type)=/.test(hashCrudo);
if (/error_code=otp_expired|error=access_denied/.test(hashCrudo)) setTimeout(() => { $('authMsg').textContent = 'Ese enlace ya venció o ya se usó. Pide otro con "Olvidé mi contraseña".'; }, 500);
const tagInicial = hashAuth ? '' : (() => { try { return decodeURIComponent(hashCrudo); } catch { return ''; } })();
if (tagInicial) { history.replaceState(null, '', location.pathname + location.search); const t = setInterval(() => { if (S.me && !$('s-home').hidden) { clearInterval(t); abrirDestino(tagInicial); } }, 300); setTimeout(() => clearInterval(t), 30000); }
setInterval(() => { if (S.me && S.couple) { renderHero(); renderMoods(); renderFeed(); } }, 60000);
document.addEventListener('visibilitychange', () => { if (document.hidden) X.lockPrivate(); else if (S.me) { refreshSoon(); X.afterBoot(); } });

// Ajustes › Avisos: cada quien decide si sus cambios le avisan a la pareja.
const cambiosBtn = $('cambiosBtn');
const pintaCambios = () => { const on = !localStorage.getItem(APAGADO); cambiosBtn.textContent = on ? 'Avisar de mis cambios: sí' : 'Avisar de mis cambios: no'; cambiosBtn.setAttribute('aria-pressed', String(on)); };
cambiosBtn.onclick = () => { localStorage.getItem(APAGADO) ? localStorage.removeItem(APAGADO) : localStorage.setItem(APAGADO, '1'); pintaCambios(); };
pintaCambios();
