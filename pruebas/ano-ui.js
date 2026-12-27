// Prueba de "Nuestro año": abre la hoja, revisa el resumen, tabla faltante y el botón de imprimir. Requiere el servidor en :8766 (carpeta work-ano).
const { chromium, devices } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const out = {};
  for (const q of ['m=home&k=1', 'm=home&k=1&ns=1', 'm=home&k=1&e=1']) {
    const ctx = await b.newContext({ ...devices['iPhone SE'], deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto('http://localhost:8766/?' + q); await p.waitForTimeout(1300);
    await p.tap('#tabbar [data-view=more], #tabbar button >> nth=-1').catch(() => {});
    await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('[data-open=ano]').click()); await p.waitForTimeout(700);
    out[q] = await p.evaluate(() => { const e = document.getElementById('p-ano'); return e && !e.hidden ? e.innerText.slice(0, 400) : 'oculto'; });
    if (q === 'm=home&k=1') {
      await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
      await p.tap('#p-ano .anoNoPrint'); await p.waitForTimeout(200);
      out.printCalls = await p.evaluate(() => window.__printed);
      await p.screenshot({ path: __dirname + '/ano.png' });
    }
    out['err ' + q] = errs; await ctx.close();
  }
  console.log(JSON.stringify(out, null, 1)); await b.close();
})();
