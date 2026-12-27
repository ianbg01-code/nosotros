// Sin fecha de inicio la app debe arrancar y mostrar Inicio. Requiere el servidor en :8766.
const { chromium, devices } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8766/?m=home&k=1&ns=1'); await p.waitForTimeout(1500);
  console.log({ inicioVisible: await p.evaluate(() => !document.getElementById('s-home').hidden), errs }); await b.close();
})();
