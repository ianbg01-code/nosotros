// Ciclo: calendario con días del mes anterior/siguiente y marca "podría terminar".
// Sirve el repo (python3 -m http.server 8766) y corre: node pruebas/ciclo-fin-ui.js
const { chromium, devices } = require('playwright'); const fs = require('fs');
const PORT = process.env.PORT || 8766;
const SHOTS = '/tmp/claude-0/s/484424711690/scratchpad';
const mock = fs.readFileSync(__dirname + '/mock6.js', 'utf8');

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const b = await chromium.launch(); let bad = 0;
  const ok = (name, v) => { console.log((v ? 'OK    ' : 'FALLA ') + name); if (!v) bad++; };
  const tel = [['Pixel 7', 'android'], ['iPhone SE', 'se']];

  for (const [dev, tag] of tel) {
    const ctx = await b.newContext({ ...devices[dev], deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: mock }));
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('dialog', d => d.accept());
    const go = async q => { await p.goto(`http://localhost:${PORT}/?m=home&${q}`); await p.waitForTimeout(1200); await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(500); };
    const shot = async n => { await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/ciclo-${tag}-${n}.png`, fullPage: true }); };

    // Ella, día 2 del periodo.
    await go('cy=me&d=2');
    const row = await p.evaluate(() => {
      const cells = [...document.querySelectorAll('#v-cycle .ck-grid > .ck-d')];
      const first = cells.slice(0, 7);
      return { n: first.length, txt: first.map(c => c.textContent.trim()), otros: first.filter(c => c.classList.contains('otro')).length };
    });
    const startsMon = await p.evaluate(() => { const d = new Date(); const f = new Date(d.getFullYear(), d.getMonth(), 1).getDay(); return f === 1; });
    ok(`[${tag}] primera fila sin celdas vacías (7 números)`, row.n === 7 && row.txt.every(t => /^\d+$/.test(t)));
    if (!startsMon) ok(`[${tag}] primera fila trae días del mes anterior (.otro)`, row.otros >= 1);
    else ok(`[${tag}] mes empieza en lunes: sin .otro en la primera fila`, row.otros === 0);

    const otroTags = await p.evaluate(() => [...document.querySelectorAll('#v-cycle .ck-d.otro')].map(c => c.tagName));
    ok(`[${tag}] las celdas .otro no son botones (${otroTags.length} revisadas)`, otroTags.length > 0 && otroTags.every(t => t === 'SPAN'));
    const otroTap = await p.evaluate(() => [...document.querySelectorAll('#v-cycle .ck-d.otro')].every(c => getComputedStyle(c).pointerEvents === 'none' && c.getAttribute('aria-hidden') === 'true'));
    ok(`[${tag}] .otro: pointer-events none y aria-hidden`, otroTap);

    const next = await p.textContent('#v-cycle .ck-next');
    ok(`[${tag}] d=2: nextText dice "podría terminar" (${next.trim()})`, next.includes('podría terminar'));
    const fin = await p.locator('#v-cycle .ck-d.fin').count();
    ok(`[${tag}] d=2: hay celdas .fin (${fin})`, fin >= 1);
    const leg = await p.evaluate(() => document.querySelector('#v-cycle .ck-legend').textContent);
    ok(`[${tag}] leyenda incluye "Podría terminar"`, leg.includes('Podría terminar'));
    await shot('ella');
    await p.screenshot({ path: `${SHOTS}/ciclo-${tag}-ella-leyenda.png`, fullPage: false, clip: await p.evaluate(() => { const r = document.querySelector('#v-cycle .ck-cal').getBoundingClientRect(); return { x: 0, y: r.top + scrollY, width: innerWidth, height: r.height }; }) }).catch(() => {});

    // Vista de pareja.
    await go('cy=her&d=2');
    const fin2 = await p.locator('#v-cycle .ck-d.fin').count();
    const next2 = await p.textContent('#v-cycle .ck-next').catch(() => '');
    ok(`[${tag}] pareja (cy=her): "podría terminar" y .fin (${fin2})`, next2.includes('podría terminar') && fin2 >= 1);
    const otroHer = await p.evaluate(() => [...document.querySelectorAll('#v-cycle .ck-d.otro')].every(c => c.tagName === 'SPAN'));
    ok(`[${tag}] pareja: .otro no son botones`, otroHer);
    await shot('pareja');

    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    ok(`[${tag}] sin desbordes horizontales`, !overflow);
    ok(`[${tag}] sin errores de consola ${JSON.stringify(errs)}`, !errs.length);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} FALLA(S)` : 'TODO OK');
  process.exit(bad ? 1 : 0);
})();
