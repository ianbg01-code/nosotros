// Prueba del girasol y el bolillo de Inicio (girasol.js + bloque "Girasol y bolillo de Inicio" de movimiento.css).
// El tiempo de las animaciones se fija con Animation.currentTime, así cada captura cae en su momento exacto.
// Servidor del repo en :8766 (o PORT=xxxx). Capturas en /tmp/claude-0/s/484424711690/scratchpad/girasol-*.png.
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = 'http://localhost:' + (process.env.PORT || 8766) + '/';
const MOCK = fs.readFileSync(__dirname + '/mock6.js', 'utf8');
const SCRIPT = path.join(__dirname, '..', 'girasol.js');
const DIR = '/tmp/claude-0/s/484424711690/scratchpad/';

(async () => {
  const b = await chromium.launch(); let bad = 0; const errs = [];
  const ok = (name, v, extra) => { console.log((v ? 'OK    ' : 'FALLA ') + name + (extra !== undefined ? '  ' + extra : '')); if (!v) bad++; };

  // Abre Inicio, fija la hora del día/noche y luego inyecta girasol.js (la página no lo incluye todavía).
  async function abrir(luz, ctxOpts = {}) {
    const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, bypassCSP: true, ...ctxOpts });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
    // index.html ya trae girasol.js; aquí se quita para inyectarlo después de fijar la hora.
    await ctx.route(u => { const x = new URL(u); return x.pathname === '/' || x.pathname.endsWith('/index.html'); }, async r => {
      const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('<script src="girasol.js" defer></script>', '') }); });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
    await p.goto(BASE + '?m=home&k=1', { timeout: 20000 });
    await p.evaluate(l => { document.documentElement.dataset.luz = l; window.__nEsc = 0;
      new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('gs-escena')) window.__nEsc++; })))
        .observe(document.body, { childList: true }); }, luz);
    await p.addScriptTag({ path: SCRIPT });
    return { ctx, p };
  }
  // Fija el tiempo `ms` de todas las animaciones de la escena (y las pausa).
  const fijar = (p, ms) => p.evaluate(t => document.getAnimations()
    .filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.gs-escena'))
    .forEach(a => { a.pause(); a.currentTime = t; }), ms);
  // Escala/altura actual leída del transform computado (matrix a/d).
  const escalas = p => p.evaluate(() => {
    const m = e => { const t = getComputedStyle(e).transform; if (t === 'none') return [1, 1]; const v = t.match(/matrix\(([^)]+)\)/)[1].split(',').map(Number); return [v[0], v[3]]; };
    return { bolillo: m(document.querySelector('.gs-bolillo'))[0], tallo: m(document.querySelector('.gs-tallo'))[1],
             petalos: m(document.querySelector('.gs-petalos'))[0] };
  });

  // ---- De día: aparece la escena con girasol y bolillo ----
  const d = await abrir('dia');
  await d.p.waitForTimeout(150);
  const partes = await d.p.evaluate(() => { const e = document.querySelector('.gs-escena');
    return e ? { girasol: !!e.querySelector('.gs-girasol'), bolillo: !!e.querySelector('.gs-bolillo'), aria: e.getAttribute('aria-hidden'),
      pe: getComputedStyle(e).pointerEvents, z: getComputedStyle(e).zIndex } : null; });
  ok('de día aparece la escena con girasol y bolillo', !!partes && partes.girasol && partes.bolillo, JSON.stringify(partes));
  ok('escena aria-hidden, sin pointer-events y z-index 1', !!partes && partes.aria === 'true' && partes.pe === 'none' && partes.z === '1');

  // Un cuarto de la entrada (0.3 s): tallo y bolillo van creciendo a la vez (la curva del proyecto
  // lleva el tallo casi al total hacia 0.6 s, así que se mide antes)
  await fijar(d.p, 300); await d.p.waitForTimeout(60);
  const mid = await escalas(d.p);
  ok('al inicio el bolillo crece junto con el tallo',
    mid.bolillo > 0.3 && mid.bolillo < 1 && mid.tallo > 0.1 && mid.tallo < 0.99,
    `(bolillo ${mid.bolillo.toFixed(2)}, tallo ${mid.tallo.toFixed(2)}, pétalos ${mid.petalos.toFixed(2)})`);
  await d.p.screenshot({ path: DIR + 'girasol-0.6s.png' });

  // 2 s: flor abierta, bolillo ya completo, vapor subiendo
  await fijar(d.p, 2000); await d.p.waitForTimeout(60);
  const dos = await escalas(d.p);
  ok('a 2 s la flor y el bolillo ya están completos', Math.abs(dos.bolillo - 1) < .02 && Math.abs(dos.tallo - 1) < .02 && Math.abs(dos.petalos - 1) < .05,
    `(bolillo ${dos.bolillo.toFixed(2)}, tallo ${dos.tallo.toFixed(2)}, pétalos ${dos.petalos.toFixed(2)})`);
  await d.p.screenshot({ path: DIR + 'girasol-2s.png' });

  // 4.5 s: ya empieza a difuminarse (opacidad entre 0 y 1)
  await fijar(d.p, 4000); await d.p.waitForTimeout(60);
  const op = await d.p.evaluate(() => +getComputedStyle(document.querySelector('.gs-escena')).opacity);
  ok('a 4 s la escena se está difuminando', op > 0.05 && op < 0.95, `(opacidad ${op.toFixed(2)})`);
  await fijar(d.p, 4500); await d.p.waitForTimeout(60);
  await d.p.screenshot({ path: DIR + 'girasol-4.5s.png' });

  // Al final (~7 s reales desde la inyección) la capa ya no existe
  await d.p.waitForTimeout(Math.max(0, 7000 - (await d.p.evaluate(() => performance.now())) + 0));
  const quedan = await d.p.evaluate(() => document.querySelectorAll('.gs-escena').length);
  ok('al final (~7 s) la escena ya no existe en el DOM', quedan === 0, '(' + quedan + ')');

  // Cambiar de pestaña y volver: no se repite
  await d.p.evaluate(() => { document.getElementById('v-home').hidden = true; });
  await d.p.waitForTimeout(100);
  await d.p.evaluate(() => { document.getElementById('v-home').hidden = false; });
  await d.p.waitForTimeout(300);
  const nTab = await d.p.evaluate(() => window.__nEsc);
  ok('al cambiar de pestaña y volver no se repite', nTab === 1, '(escenas creadas: ' + nTab + ')');

  // Vuelta de segundo plano tras más de 30 min: sí se repite
  await d.p.evaluate(() => {
    let oculto = false; Object.defineProperty(document, 'hidden', { configurable: true, get: () => oculto });
    window.__realNow = Date.now; window.__extra = 0; Date.now = () => window.__realNow() + window.__extra;
    // luz.js vuelve a leer la hora real al cambiar de visibilidad; se fija mediodía para esta prueba
    Date.prototype.getHours = () => 12;
    oculto = true; document.dispatchEvent(new Event('visibilitychange'));
    window.__extra = 31 * 60 * 1000; oculto = false; document.dispatchEvent(new Event('visibilitychange'));
  });
  await d.p.waitForTimeout(150);
  const nBg = await d.p.evaluate(() => window.__nEsc);
  ok('tras más de 30 min en segundo plano se repite', nBg === 2, '(escenas creadas: ' + nBg + ')');
  await d.ctx.close();

  // ---- De noche: sale una escena de ellos dos y reacciona al toque ----
  const n = await abrir('noche');
  await n.p.waitForTimeout(800);
  const nNoche = await n.p.evaluate(() => document.querySelectorAll('.gs-escena').length);
  ok('de noche sale una escena', nNoche === 1, '(' + nNoche + ')');
  const caja = await n.p.locator('.gs-peli').boundingBox();
  await n.p.mouse.click(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await n.p.waitForTimeout(200);
  ok('al tocarla se dicen algo', (await n.p.locator('.gs-dice').textContent()).length > 3);
  await n.ctx.close();

  // ---- Reducir movimiento: solo fundido, sin transform animado, se quita pronto ----
  const r = await abrir('dia', { reducedMotion: 'reduce' });
  await r.p.waitForTimeout(150);
  const rInfo = await r.p.evaluate(() => {
    const e = document.querySelector('.gs-escena'); if (!e) return null;
    return { anim: getComputedStyle(e).animationName, bolilloAnim: getComputedStyle(document.querySelector('.gs-bolillo')).animationName,
      vapor: getComputedStyle(document.querySelector('.gs-vapor')).display };
  });
  ok('reducir movimiento: hay fundido y no hay animación de crecer ni vapor', !!rInfo && /gsFundido/.test(rInfo.anim) && rInfo.bolilloAnim === 'none' && rInfo.vapor === 'none', JSON.stringify(rInfo));
  await r.p.waitForTimeout(3000);
  const rQuedan = await r.p.evaluate(() => document.querySelectorAll('.gs-escena').length);
  ok('reducir movimiento: la escena se quita antes de 3 s', rQuedan === 0, '(' + rQuedan + ')');
  await r.ctx.close();

  // ---- Errores de consola ----
  ok('sin errores de consola', errs.length === 0, errs.length ? JSON.stringify(errs) : '');

  await b.close();
  console.log(bad ? 'FALLAN ' + bad + ' caso(s)' : 'TODO OK');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FALLA excepción:', e); process.exit(1); });
