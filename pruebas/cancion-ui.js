// Prueba de Canción de la semana: hoja, escritura (upsert) y tabla faltante. Requiere el servidor en :8766 (copia de trabajo).
const { chromium, devices } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const out = {};
  const dir = __dirname + '/shots6';
  for (const q of ['m=home&k=1&ns=1', 'm=home&k=1&e=1']) {
    const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto('http://localhost:8766/?' + q); await p.waitForTimeout(1300); await p.evaluate(() => document.querySelectorAll('details.addBox').forEach(d => { d.open = true; })); // formularios plegados
    await p.tap('#tabbar [data-view=more]'); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('[data-open=cancion]').click()); await p.waitForTimeout(700);
    out[q + ' hoja'] = await p.evaluate(() => { const e = document.getElementById('p-cancion'); return e && !e.hidden ? e.innerText.slice(0, 300) : 'oculto'; });
    if (q.indexOf('e=1') < 0) {
      await p.evaluate(() => { window.__writes.length = 0; });
      await p.fill('#p-cancion input[aria-label=Canción]', 'Bésame mucho'); await p.fill('#p-cancion input[aria-label=Artista]', 'Consuelo Velázquez');
      await p.fill('#p-cancion input[aria-label="Enlace de la canción"]', 'http://no-seguro.example'); await p.tap('#p-cancion form button[type=submit]'); await p.waitForTimeout(400);
      out.write_http = await p.evaluate(() => window.__writes.length);
      await p.fill('#p-cancion input[aria-label="Enlace de la canción"]', 'https://example.com/cancion'); await p.tap('#p-cancion form button[type=submit]'); await p.waitForTimeout(500);
      out.write = await p.evaluate(() => window.__writes.map(w => [w[0], w[1], Object.keys(w[2]).join(',')]));
      await p.screenshot({ path: dir + '/shots-cancion-ok.png' });
    } else {
      await p.screenshot({ path: dir + '/shots-cancion-falta.png' });
    }
    out['err ' + q] = errs; await ctx.close();
  }
  console.log(JSON.stringify(out, null, 1)); await b.close();
})();
