// Vista del ciclo en 3 teléfonos: ella (normal y modo preciso), su pareja y sin schema7.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const CASES = [['ella', 'cy=me&d=12'], ['ella-preciso', 'cy=me&d=20&p=1'], ['ella-periodo', 'cy=me&d=2'], ['pareja', 'cy=her&d=24'], ['falta7', 'cy=me&d=12&e=1'], ['intro', '']];
(async () => {
  const b = await chromium.launch(); const out = __dirname + '/shots-ciclo'; fs.mkdirSync(out, { recursive: true });
  let bad = 0;
  for (const [dev, name] of [[devices['iPhone 13'], 'iphone'], [devices['iPhone SE'], 'se'], [devices['Pixel 7'], 'android']]) {
    const ctx = await b.newContext({ ...dev, deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    const shot = async n => { await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}-${n}.png`, fullPage: true }); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) errs.push('overflow ' + n); };
    for (const [n, q] of CASES) {
      await p.goto('http://localhost:8766/?m=home&' + q); await p.waitForTimeout(1200);
      if (n === 'ella') await shot('home');
      if (n === 'intro') { await p.tap('#tabbar [data-view=cycle]'); await shot(n); continue; }
      await p.tap('#tabbar [data-view=cycle]'); await shot(n);
      if (n === 'ella') {
        await p.tap('.ck-today summary'); await shot('ella-registro');
        await p.locator('button.ck-d:not([disabled])').first().evaluate(b => b.click()); await shot('ella-dia');
        await p.tap('[data-k=mas] > summary'); await p.tap('[data-k=imp] summary'); await shot('ella-importar');
        await p.fill('.cyc textarea[aria-label="Fechas para importar"]', '5 al 9 de marzo\n2 de abril\n30/04/2026');
        await p.click('text=Revisar fechas'); await shot('ella-importar-vista');
      }
    }
    console.log(name, errs); bad += errs.length; await ctx.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
