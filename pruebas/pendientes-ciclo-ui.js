// Pendientes del ciclo (UI): borrado total incluye pastillas y métodos; en periodos futuros el "podría terminar" es un rango.
// Requiere el servidor en PUERTO (8766): python3 -m http.server 8766. Sale 1 si algo falla.
const { chromium, devices } = require('playwright'); const fs = require('fs');
const PORT = process.env.PUERTO || process.argv[2] || 8766;
const base = fs.readFileSync(__dirname + '/mock6.js', 'utf8');
// Anota también los borrados (el mock normal los ignora).
const rec = base.replace('update(){return api},delete(){return api}', "update(r){window.__writes.push(['update',table,r]);return api},delete(){window.__writes.push(['delete',table]);return api}");
// Duraciones distintas por periodo: con el mock original todas miden 6 días y el rango de fin sería de un solo día.
const mockDur = rec.replace('end_date:(i||n>5)?d(n-5):null', 'end_date:(i||n>5)?d(n-4-i):null');
let bad = 0;
const ok = (name, v) => { console.log((v ? 'OK    ' : 'FALLA ') + name); if (!v) bad++; };

(async () => {
  if (!mockDur.includes('d(n-4-i)')) { console.log('FALLA no se pudo preparar el mock de duraciones'); process.exit(1); }
  const b = await chromium.launch();
  const abrir = async (mockTxt, q) => {
    const ctx = await b.newContext({ ...devices['iPhone SE'], deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: mockTxt }));
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('dialog', d => d.accept());
    await p.goto(`http://localhost:${PORT}/?m=home&${q}`); await p.waitForTimeout(1200);
    await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(400);
    return { ctx, p, errs };
  };

  // 1. Borrado total: ec_doses (taken_by = yo) y contraception (about = yo).
  {
    const { ctx, p, errs } = await abrir(rec, 'cy=me&d=12&k=1');
    await p.tap('[data-k=mas] > summary'); await p.waitForTimeout(250);
    await p.tap('[data-k=set] summary'); await p.waitForTimeout(250);
    await p.tap('text=Borrar todo mi calendario'); await p.waitForTimeout(700);
    const w = await p.evaluate(() => window.__writes.filter(x => x[0] === 'delete').map(x => x[1]));
    ok('el borrado incluye ec_doses', w.includes('ec_doses'));
    ok('el borrado incluye contraception', w.includes('contraception'));
    ok('el borrado sigue tocando las tablas del ciclo', w.includes('cycle_days') && w.includes('cycle_settings'));
    ok('no se borran las relaciones', !w.includes('intimacy'));
    ok('se avisa que el borrado terminó', await p.evaluate(() => /Calendario borrado/.test(document.body.innerText)));
    await ctx.close();
    ok('borrado: sin errores de consola ' + JSON.stringify(errs), !errs.length);
  }

  // 1b. Si la tabla no existe (e=1), el borrado sigue sin mostrar error.
  {
    const { ctx, p, errs } = await abrir(rec, 'cy=me&d=12&k=1&e=1');
    await p.tap('[data-k=mas] > summary'); await p.waitForTimeout(250);
    await p.tap('[data-k=set] summary'); await p.waitForTimeout(250);
    await p.tap('text=Borrar todo mi calendario'); await p.waitForTimeout(700);
    ok('tabla faltante: se ignora y termina el borrado', await p.evaluate(() => /Calendario borrado/.test(document.body.innerText)));
    ok('tabla faltante: sin errores de consola ' + JSON.stringify(errs), !errs.length);
    await ctx.close();
  }

  // 2. Periodos futuros: el "podría terminar" es un rango de días, no uno solo.
  {
    const { ctx, p, errs } = await abrir(mockDur, 'cy=me&d=12');
    const cuenta = () => p.evaluate(() => document.querySelectorAll('#v-cycle .ck-d.fin').length);
    let total = await cuenta();
    // Hasta dos meses hacia adelante, buscando un mes con al menos dos días de "podría terminar" seguidos.
    let maxSeguidos = 0;
    for (let i = 0; i < 3; i++) {
      const seguidos = await p.evaluate(() => {
        const dias = [...document.querySelectorAll('#v-cycle .ck-d.fin')].map(x => +x.textContent);
        let mejor = 0, cur = 0, prev = -2;
        for (const d of dias) { cur = d === prev + 1 ? cur + 1 : 1; prev = d; mejor = Math.max(mejor, cur); }
        return { n: dias.length, mejor };
      });
      total = Math.max(total, seguidos.n);
      maxSeguidos = Math.max(maxSeguidos, seguidos.mejor);
      const next = p.locator('#v-cycle .ck-nav', { hasText: '›' }).first();
      if (await next.isDisabled().catch(() => true)) break;
      await next.tap(); await p.waitForTimeout(350);
    }
    ok('periodos futuros: hay más de un .fin', total > 1);
    ok('periodos futuros: el fin cubre varios días seguidos (rango)', maxSeguidos >= 2);
    ok('periodos futuros: sin errores de consola ' + JSON.stringify(errs), !errs.length);
    await ctx.close();
  }

  await b.close();
  console.log(bad ? 'FALLA: ' + bad + ' comprobación(es)' : 'TODO OK');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FALLA ' + e.message); process.exit(1); });
