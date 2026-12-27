// Los accesos de Inicio aprenden: abrir el Frasco dos veces y la Receta una vez los pone arriba al volver a abrir la app.
const { chromium, devices } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js','utf8') }));
const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8766/?m=home&k=1'); await p.waitForTimeout(1500);
const acc = () => p.evaluate(()=>[...document.querySelectorAll('.accesos .acc')].map(x=>x.textContent));
const antes = await acc();
for (const n of ['frasco', 'frasco', 'recetas']) { await p.evaluate(n=>document.querySelector('#v-more [data-open='+n+']').click(), n); await p.waitForTimeout(500); await p.evaluate(()=>document.getElementById('closeSheet').click()); await p.waitForTimeout(500); }
const igual = await acc();
await p.reload(); await p.waitForTimeout(1500);
const despues = await acc();
const ok = JSON.stringify(antes) === JSON.stringify(igual) && despues[0] === 'Frasco de gratitud' && despues.includes('Recetas juntos') && !errs.length;
console.log({ antes, igual, despues, errs }); console.log(ok ? 'OK' : 'FALLA'); await b.close(); process.exit(ok ? 0 : 1); })();
