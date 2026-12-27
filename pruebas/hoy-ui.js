const { chromium, devices } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const out=__dirname+'/shots-hoy'; fs.mkdirSync(out,{recursive:true});
for (const [dev,n] of [[devices['iPhone SE'],'se'],[devices['Pixel 7'],'px']]) {
const ctx = await b.newContext({ ...dev, deviceScaleFactor: 1 });
await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync('/home/user/nosotros/pruebas/mock6.js','utf8') }));
const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
await p.goto('http://localhost:8766/?m=home&k=1'); await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/${n}-inicio.png` });
const on1 = await p.evaluate(()=>document.getElementById('hoyBtn').classList.contains('on'));
await p.tap('#hoyBtn'); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${n}-hoy.png` });
const txt = await p.evaluate(()=>[...document.querySelectorAll('.hoyItem .hoyT')].map(x=>x.textContent));
await p.tap('.hoyItem:not([disabled])'); await p.waitForTimeout(900);
const where = await p.evaluate(()=>({panel: document.querySelector('.panel.on')?.id, ov: !document.getElementById('overlay').hidden}));
const on2 = await p.evaluate(()=>document.getElementById('hoyBtn').classList.contains('on'));
console.log(n, errs, on1, on2, txt, where); await ctx.close(); }
await b.close(); })();
