// Prueba de Lugares por probar: hoja, escritura y tabla faltante. Requiere el servidor en :8766 (copia de trabajo).
const { chromium, devices } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const out = {};
  for (const q of ['m=home&k=1', 'm=home&k=1&e=1']) {
    const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto('http://localhost:8766/?' + q); await p.waitForTimeout(1300); await p.evaluate(() => document.querySelectorAll('details.addBox').forEach(d => { d.open = true; })); // formularios plegados
    await p.tap('#tabbar [data-view=more]'); await p.waitForTimeout(400);
    await p.evaluate(()=>document.querySelector('#v-more [data-open=lugares]').click()); await p.waitForTimeout(700);
    const vis = await p.evaluate(() => { const e = document.getElementById('p-lugares'); return e && !e.hidden ? e.innerText.slice(0, 500) : 'oculto'; });
    if (q.indexOf('e=1') < 0) {
      await p.evaluate(() => window.__writes.length = 0);
      await p.fill('#p-lugares input[type=text]', 'Café Prueba');
      await p.tap('#p-lugares .seg button[data-v=cafe]');
      await p.tap('#p-lugares .lugaresFiltro button[data-v=comer]');
      await p.tap('#p-lugares form button[type=submit]'); await p.waitForTimeout(500);
      out.write = JSON.stringify(await p.evaluate(() => window.__writes.map(w => [w[0], w[1], Object.keys(w[2]).join(',')])));
      await p.screenshot({ path: __dirname + '/shots6/lugares.png', fullPage: true });
    }
    out[q] = vis; out['err ' + q] = errs;
    await ctx.close();
  }
  console.log(JSON.stringify(out, null, 1)); await b.close();
})();
