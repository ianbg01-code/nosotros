// Prueba de Métodos anticonceptivos (pestaña Ciclo, #metodoBody): detalles, alta de método, tabla faltante y consola.
// Requiere el servidor en PUERTO (8766); si no responde, este script lo arranca y lo detiene al final.
// Captura en iPhone SE: /tmp/claude-0/s/484424711690/scratchpad/metodo-se.png
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const { spawn } = require('child_process');
const PUERTO = process.env.PUERTO || '8766';
const RAIZ = path.join(__dirname, '..');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock6.js'), 'utf8');
const CAPTURA = '/tmp/claude-0/s/484424711690/scratchpad/metodo-se.png';
const fallos = [];
const check = (ok, msg) => { console.log((ok ? 'OK    ' : 'FALLA ') + msg); if (!ok) fallos.push(msg); return ok; };

async function servidorArriba() {
  try { const r = await fetch('http://localhost:' + PUERTO + '/metodo.js'); return r.ok; } catch { return false; }
}

async function abrirCiclo(b, dispositivo, query) {
  const ctx = await b.newContext({ ...devices[dispositivo], deviceScaleFactor: 1 });
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto('http://localhost:' + PUERTO + '/?' + query); await p.waitForTimeout(1300);
  await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(700); await p.tap('#cyT-intim'); await p.waitForTimeout(200);
  return { ctx, p, errs };
}

(async () => {
  let srv = null;
  if (!(await servidorArriba())) {
    srv = spawn('python3', ['-m', 'http.server', PUERTO], { cwd: RAIZ, detached: false, stdio: 'ignore' });
    for (let i = 0; i < 30 && !(await servidorArriba()); i++) await new Promise(r => setTimeout(r, 200));
  }
  const b = await chromium.launch();
  try {
    // 1) Detalles del DIU de cobre (visible, de la pareja) con sus cifras.
    {
      const { ctx, p, errs } = await abrirCiclo(b, 'iPhone SE', 'm=home&k=1&cy=her');
      const det = p.locator('#metodoBody details.me-det');
      check(await det.count() >= 1, 'hay al menos un "Ver detalles" en métodos activos');
      const txt = await p.locator('#metodoBody').textContent();
      const dets = await det.allTextContents();
      const cobre = dets.find(t => /0\.6%/.test(t)) || '';
      check(/0\.6%/.test(txt) && /0\.8%/.test(txt), 'los detalles muestran 0.6% y 0.8% del DIU de cobre');
      check(/0\.6%uso perfecto/.test(cobre) && /0\.8%uso típico \(estimado\)/.test(cobre), 'cifras: 0.6% perfecto y 0.8% típico (estimado)');
      check(/No protege de infecciones de transmisión sexual/.test(cobre), 'línea de ITS: no');
      check(/el calendario sigue su ciclo/.test(cobre), 'calendario: el calendario sigue su ciclo (método no hormonal)');
      check(/Efectos secundarios y riesgos/.test(cobre) && /ferritina/.test(cobre), 'efectos secundarios del documento');
      check(/conserva tu ciclo natural/.test(cobre), 'las notas aparecen (texto de la nota del DIU de cobre)');
      check((await p.locator('#metodoBody .me-det-list li').count()) >= 1, 'notas en lista (ul > li)');
      check((await p.locator('#metodoBody .me-fuente').textContent()) === 'Cifras del documento de referencia (sección 7); puede haber otros efectos. El uso típico es una estimación.', 'línea fija debajo de la tarjeta');
      // Pliega/abre y captura en iPhone SE.
      await p.locator('#metodoBody details.me-det summary').first().tap(); await p.waitForTimeout(300);
      check(await p.locator('#metodoBody details.me-det[open]').count() >= 1, 'el "Ver detalles" se abre al tocarlo');
      const desborde = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      check(!desborde, 'iPhone SE: sin desborde horizontal');
      const chicos = await p.evaluate(() => [...document.querySelectorAll('#metodoBody summary')].filter(e => e.checkVisibility() && e.getBoundingClientRect().height < 44).length);
      check(chicos === 0, 'iPhone SE: los "Ver detalles" miden al menos 44 px de alto');
      await p.locator('#metodoBody summary', { hasText: 'Conocer todos los métodos' }).tap(); await p.waitForTimeout(300);
      const imp = p.locator('#metodoBody .me-fold details.me-det', { hasText: 'Implante' });
      await imp.locator('summary').tap(); await p.waitForTimeout(300);
      check(/uso perfecto/i.test(await imp.innerText()), 'la lista muestra los detalles de un método que no se usa');
      check(await p.locator('#metodoBody .me-fold details.me-det').count() === 12, 'la lista tiene los 12 métodos');
      await p.screenshot({ path: CAPTURA.replace('.png', '-lista.png') });
      await p.locator('#metodoBody').scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
      fs.mkdirSync(path.dirname(CAPTURA), { recursive: true });
      await p.screenshot({ path: CAPTURA });
      check(errs.length === 0, 'caso 1 sin errores de consola ' + JSON.stringify(errs));
      await ctx.close();
    }

    // 2) Agregar método propio: escribe en contraception.
    {
      const { ctx, p, errs } = await abrirCiclo(b, 'Pixel 7', 'm=home&k=1&cy=her');
      await p.evaluate(() => window.__writes.length = 0);
      await p.locator('#metodoBody summary', { hasText: 'Agregar método' }).tap(); await p.waitForTimeout(400);
      await p.locator('#metodoBody form.me-form .me-chip', { hasText: 'Ambos' }).tap(); await p.waitForTimeout(200);
      await p.locator('#metodoBody form.me-form .me-chip', { hasText: 'Condón' }).tap(); await p.waitForTimeout(200);
      await p.locator('#metodoBody form.me-form button[type=submit]').tap(); await p.waitForTimeout(500);
      const w = await p.evaluate(() => window.__writes.map(x => [x[0], x[1]]));
      check(w.some(x => x[0] === 'insert' && x[1] === 'contraception'), 'agregar método propio hace insert en contraception');
      check(errs.length === 0, 'caso 2 sin errores de consola ' + JSON.stringify(errs));
      await ctx.close();
    }

    // 3) Tabla faltante: mensaje amable, sin errores.
    {
      const { ctx, p, errs } = await abrirCiclo(b, 'iPhone SE', 'm=home&k=1&cy=her&e=1');
      const aviso = await p.locator('#metodoBody').textContent();
      check(/Esta parte aún se está preparando/.test(aviso), 'con e=1 aparece "Esta parte aún se está preparando"');
      check(errs.length === 0, 'caso 3 sin errores de consola ' + JSON.stringify(errs));
      await ctx.close();
    }

    // 4) Consola limpia en la vista normal.
    {
      const { ctx, errs } = await abrirCiclo(b, 'Pixel 7', 'm=home&k=1&cy=me');
      check(errs.length === 0, 'vista normal sin errores de consola ' + JSON.stringify(errs));
      await ctx.close();
    }
  } catch (e) {
    check(false, 'excepción: ' + e.message);
  } finally {
    await b.close();
    if (srv) srv.kill();
  }
  console.log(fallos.length ? 'FALLARON: ' + fallos.length : 'TODO OK');
  process.exit(fallos.length ? 1 : 0);
})();
