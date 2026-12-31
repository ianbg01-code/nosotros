// Prueba de las luciérnagas de Inicio (luciernagas.js + bloque "Luciérnagas de Inicio" de movimiento.css).
// Reloj virtual: performance.now y el timestamp de rAF salen de window.__vt, así cada momento es exacto.
// Servidor del repo en :8766 (o PORT=xxxx). Capturas en /tmp/claude-0/s/484424711690/scratchpad/.
const { chromium, devices } = require('playwright'); const fs = require('fs');
const BASE = 'http://localhost:' + (process.env.PORT || 8766) + '/';
const MOCK = fs.readFileSync(__dirname + '/mock6.js', 'utf8');
const DIR = '/tmp/claude-0/s/484424711690/scratchpad/';
const TOTAL = 32.2; // PASEO 22 + JUNTAR 3 + TRAZO 3.2 + BRILLO 2.4 + SOLTAR 1.6
const INICIO = 8;   // el primer cuadro con Inicio visible arranca en s = 8 (t0 = now - 8000)

const INIT = () => {
  window.__vt = 0;
  performance.now = () => window.__vt * 1000 + 1000;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = f => raf(() => f(window.__vt * 1000 + 1000));
};

(async () => {
  const b = await chromium.launch(); let bad = 0; const errs = [];
  const ok = (name, v, extra) => { console.log((v ? 'OK    ' : 'FALLA ') + name + (extra !== undefined ? '  ' + extra : '')); if (!v) bad++; };

  // Abre Inicio con el reloj virtual y devuelve la página + función para fijar el tiempo `s` de la animación.
  async function abrir(ctxOpts) {
    const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, ...ctxOpts });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
    await ctx.addInitScript(INIT);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
    await p.goto(BASE + '?m=home&k=1', { timeout: 20000 });
    await p.evaluate(() => { document.documentElement.dataset.luz = 'noche'; }); // las luciérnagas salen solo de noche
    await p.waitForTimeout(2500);
    const at = async s => { await p.evaluate(v => { window.__vt = v; }, s - INICIO); await p.waitForTimeout(120); };
    return { ctx, p, at };
  }

  { // De día no hay luciérnagas
    const d = await abrir({}); await d.p.evaluate(() => { document.documentElement.dataset.luz = 'dia'; }); await d.p.waitForTimeout(300);
    const vis = await d.p.evaluate(() => { const c = document.querySelector('.lucis'); return !!c && !c.hidden; });
    console.log((vis ? 'FALLA' : 'OK   ') + ' de día no se ven'); if (vis) process.exitCode = 1; await d.ctx.close();
  }
  // ---- Caso principal (reloj normal) ----
  const { ctx, p, at } = await abrir({});
  const luci = () => p.evaluate(() => [...document.querySelectorAll('.lucis .luci')].map(e => e.style.transform));
  const dotsOn = () => p.evaluate(() => [...document.querySelectorAll('.luci-corazon i')].filter(e => parseFloat(e.style.opacity) > 0).length);
  const dotsTotal = () => p.evaluate(() => document.querySelectorAll('.luci-corazon i').length);
  const glow = () => p.evaluate(() => [...document.querySelectorAll('.lucis .luci b')].map(e => {
    const m = /scale\(([\d.]+)\)/.exec(e.style.transform); return m ? +m[1] : 0; }));

  const n = await p.evaluate(() => document.querySelectorAll('.lucis .luci').length);
  ok('hay exactamente 2 .lucis .luci', n === 2, '(' + n + ')');

  await at(12); const t1 = await luci();
  await at(13); const t2 = await luci();
  ok('se mueven (transform cambia entre dos momentos)', t1[0] !== t2[0] && t1[1] !== t2[1]);
  await p.screenshot({ path: DIR + 'luci-paseo.png' });

  // Trazo: al inicio pocos puntos, a mitad algunos, al final de la fase todos menos la punta
  await at(25.3); const d0 = await dotsOn();
  await at(26.5); const d1 = await dotsOn();
  await at(27.8); const d2 = await dotsOn();
  const tot = await dotsTotal();
  ok('trazo: puntos del corazón aparecen progresivamente', d0 < d1 && d1 < d2 && d2 <= tot, `(${d0} < ${d1} < ${d2} de ${tot})`);
  await at(26.5); await p.screenshot({ path: DIR + 'luci-trazo.png' });

  // Corazón cerrado: todos los puntos encendidos y brillo fuerte
  await at(29.3); const dFin = await dotsOn();
  ok('al cerrar el corazón están todos los puntos', dFin === tot, `(${dFin}/${tot})`);
  const g = await glow();
  ok('al final brillan más (scale del b interior > 1.5)', g.length === 2 && Math.max(...g) > 1.5, '(' + g.map(x => x.toFixed(2)).join(', ') + ')');
  await p.screenshot({ path: DIR + 'luci-corazon.png' });

  // Otra pestaña: #v-home oculto -> la capa queda oculta
  await p.evaluate(() => { document.getElementById('v-home').hidden = true; });
  await p.waitForTimeout(150);
  const oculta = await p.evaluate(() => { const c = document.querySelector('.lucis'); return !c || c.hidden || getComputedStyle(c).display === 'none'; });
  ok('al cambiar de pestaña (#v-home hidden) la capa .lucis queda oculta', oculta);
  await p.evaluate(() => { document.getElementById('v-home').hidden = false; });
  await p.waitForTimeout(150);
  const vuelve = await p.evaluate(() => !document.querySelector('.lucis').hidden);
  ok('al volver a Inicio la capa se muestra otra vez', vuelve);

  await ctx.close();

  // ---- Reducir movimiento: no se crea .lucis ----
  const r = await abrir({ reducedMotion: 'reduce' });
  const creado = await r.p.evaluate(() => document.querySelectorAll('.lucis').length);
  ok('con reducedMotion no se crea .lucis', creado === 0, '(' + creado + ')');
  await r.ctx.close();

  // ---- Errores de consola ----
  ok('sin errores de consola', errs.length === 0, errs.length ? JSON.stringify(errs) : '');

  await b.close();
  console.log(bad ? 'FALLAN ' + bad + ' caso(s)' : 'TODO OK');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FALLA excepción:', e); process.exit(1); });
