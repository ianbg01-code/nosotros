// Con permiso de ella (pl=1), la pareja ve "Le bajó hoy" y puede tocar días pasados; sin permiso, no.
const { chromium, devices } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const out = __dirname + '/shots-hoy'; fs.mkdirSync(out, { recursive: true });
const res = {};
for (const [k, q] of [['pareja-con', 'cy=her&d=12&pl=1'], ['pareja-sin', 'cy=her&d=12&pl=0'], ['ella-ajustes', 'cy=me&d=12&pl=0'], ['ella-sin10', 'cy=me&d=12']]) {
  const ctx = await b.newContext({ ...devices['iPhone SE'], deviceScaleFactor: 1 });
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8766/?m=home&k=1&' + q); await p.waitForTimeout(1500);
  await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(600);
  const r = { errs };
  r.boton = await p.evaluate(() => [...document.querySelectorAll('.ck-today .ck-act button')].map(x => x.textContent));
  r.diasTocables = await p.evaluate(() => [...document.querySelectorAll('button.ck-d')].filter(x => !x.disabled).length);
  if (k === 'pareja-sin') {
    // Sin permiso: los días pasados se tocan, pero la tarjeta no ofrece Empezó/Terminó; sí relación y pastilla.
    await p.evaluate(() => [...document.querySelectorAll('button.ck-d')].filter(x => !x.disabled)[2].click()); await p.waitForTimeout(400);
    r.diaPasado = await p.evaluate(() => [...document.querySelectorAll('.ck-today .ck-act button')].map(x => x.textContent));
    r.diaRelacion = await p.evaluate(() => !!document.querySelector('.ck-today [data-fk="dday-tg-rel"]'));
    r.diaPastilla = await p.evaluate(() => !!document.querySelector('.ck-today [data-fk="dday-tg-ec"]'));
    await p.screenshot({ path: out + '/anota-' + k + '.png' });
  }
  if (k.startsWith('pareja-con')) {
    await p.evaluate(() => [...document.querySelectorAll('button.ck-d')].filter(x => !x.disabled)[2].click()); await p.waitForTimeout(400);
    r.diaPasado = await p.evaluate(() => [...document.querySelectorAll('.ck-today .ck-act button')].map(x => x.textContent));
    r.sinRegistroDiario = await p.evaluate(() => !document.querySelector('.ck-today details'));
    await p.screenshot({ path: out + '/anota-' + k + '.png' });
  }
  if (k.startsWith('ella')) {
    await p.evaluate(() => { const d = document.querySelector('[data-k="set"]'); d.open = true; d.dispatchEvent(new Event('toggle')); }); await p.waitForTimeout(400);
    r.ajuste = await p.evaluate(() => [...document.querySelectorAll('[data-k="set"] label, [data-k="set"] .hint')].map(x => x.textContent).filter(t => /anote/.test(t)));
    if (k === 'ella-ajustes') await p.screenshot({ path: out + '/anota-ajustes.png', fullPage: true });
  }
  res[k] = r; await ctx.close();
}
console.log(JSON.stringify(res, null, 1));
const ok = res['pareja-con'].boton.includes('Le bajó hoy') && res['pareja-con'].diasTocables > 0 && res['pareja-con'].diaPasado.includes('Empezó este día') && res['pareja-con'].sinRegistroDiario
  && !res['pareja-sin'].boton.length && res['pareja-sin'].diasTocables > 0 && res['pareja-sin'].diaPasado.length === 1 && res['pareja-sin'].diaPasado[0] === 'Volver a hoy' && res['pareja-sin'].diaRelacion && res['pareja-sin'].diaPastilla &&res['ella-ajustes'].ajuste.some(t => /Permitir/.test(t)) && res['ella-sin10'].ajuste.some(t => /todavía no está disponible/.test(t))
  && Object.values(res).every(r => !r.errs.length);
console.log(ok ? 'OK' : 'FALLA'); await b.close(); process.exit(ok ? 0 : 1); })();
