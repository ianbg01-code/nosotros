// Prueba de Rutina compartida: hoja, escrituras y tabla faltante. Requiere el servidor en PUERTO (8766).
const { chromium, devices } = require('playwright'); const fs = require('fs');
const PUERTO = process.env.PUERTO || '8766';
(async () => {
  const b = await chromium.launch(); const out = {}; const dir = __dirname + '/shots6'; fs.mkdirSync(dir, { recursive: true });
  for (const q of ['m=home&k=1', 'm=home&k=1&e=1']) {
    const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto('http://localhost:' + PUERTO + '/?' + q); await p.waitForTimeout(1300);
    await p.tap('#tabbar [data-view=more], #tabbar button >> nth=-1').catch(() => {});
    await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('[data-open=rutina]').click()); await p.waitForTimeout(700);
    const vis = await p.evaluate(() => { const e = document.getElementById('p-rutina'); return e && !e.hidden ? e.innerText.slice(0, 500) : 'oculto'; });
    if (q.indexOf('e=1') < 0) {
      await p.evaluate(() => window.__writes.length = 0);
      await p.tap('#p-rutina .routineChk[aria-pressed="false"] >> nth=0'); await p.waitForTimeout(500);
      await p.evaluate(() => { document.querySelector('#p-rutina details.addBox').open = true; }); await p.fill('#p-rutina .routineAdd input', 'Caminar 10 minutos'); await p.tap('#p-rutina .routineAdd button[type=submit]'); await p.waitForTimeout(500);
      out.writes = JSON.stringify(await p.evaluate(() => window.__writes.map(w => [w[0], w[1], Object.keys(w[2]).join(',')])));
      await p.screenshot({ path: dir + '/rutina.png' });
    }
    out[q] = vis; out['err ' + q] = errs; await ctx.close();
  }
  // Desbordamiento en iPhone SE
  const se = await b.newContext({ ...devices['iPhone SE'], deviceScaleFactor: 1 });
  await se.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
  const sp = await se.newPage(); await sp.goto('http://localhost:' + PUERTO + '/?m=home&k=1'); await sp.waitForTimeout(1300);
  await sp.tap('#tabbar [data-view=more], #tabbar button >> nth=-1').catch(() => {}); await sp.waitForTimeout(500);
  await sp.evaluate(() => document.querySelector('[data-open=rutina]').click()); await sp.waitForTimeout(700);
  out.se_overflow = await sp.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  await sp.screenshot({ path: dir + '/rutina-se.png' });
  console.log(JSON.stringify(out, null, 1)); await b.close();
})();
