// Textos nuevos: racha del reto, "Esto o aquello" con 0 respuestas. Requiere el servidor en :8766.
const { chromium, devices } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const out = {};
  for (const q of ['m=home&k=1', 'm=home']) {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8766/?' + q); await p.waitForTimeout(1300);
    for (const id of ['reto', 'esto']) out[q + ' ' + id] = await p.evaluate(i => { const e = document.getElementById('p-' + i); return e ? e.innerText.replace(/\n+/g, ' | ').slice(0, 260) : 'sin hoja'; }, id);
    out['err ' + q] = errs;
  }
  console.log(out); await b.close();
})();
