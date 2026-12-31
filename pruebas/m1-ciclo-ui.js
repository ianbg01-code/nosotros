// Ciclo: regresiones de la ronda de mejoras. Sirve el repo y corre: node pruebas/m1-ciclo-ui.js [puerto]
const { chromium, devices } = require('playwright'); const fs = require('fs');
const PORT = process.argv[2] || 8766, out = process.env.SHOTS;
const base = fs.readFileSync(__dirname + '/mock6.js', 'utf8');
// Anota también borrados y cambios, que el mock normal ignora.
const rec = base.replace('update(){return api},delete(){return api}', "update(r){window.__writes.push(['update',table,r]);return api},delete(){window.__writes.push(['delete',table]);return api}");
const own = "  if (params.get('own')) T.cycle_settings.push({user_id:A,share:false,remind:true,mode:'normal'});\n  if (params.get('horm')) T.cycle_settings[0].mode='hormonal';\n  if (params.get('nodays')) T.cycle_days=[];\n  if (params.get('p')) T.members";
const mock = rec.replace("  if (params.get('p')) T.members", own);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const ok = (name, v) => { console.log((v ? 'OK    ' : 'FALLA ') + name); if (!v) bad++; };
  const ctx = await b.newContext({ ...devices['iPhone SE'], deviceScaleFactor: 1 });
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: mock }));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('dialog', d => d.accept());
  const go = async q => { await p.goto(`http://localhost:${PORT}/?m=home&${q}`); await p.waitForTimeout(1200); await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(400); await p.tap('#cyT-ciclo'); await p.waitForTimeout(150); };
  const text = () => p.evaluate(() => document.getElementById('cycleBody').innerText + '\n' + document.getElementById('cycleMore').innerText); // Ciclo + Más
  const wide = async n => { ok('sin desbordes: ' + n, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (out) await p.screenshot({ path: `${out}/${n}.png`, fullPage: true }); };

  await go('cy=me&d=10');
  await p.tap('.ck-today summary');
  await p.fill('textarea[aria-label="Nota del día"]', 'hola');
  await p.tap('.ck-chip:text-is("Feliz")'); await p.waitForTimeout(700);
  ok('tocar un ánimo tras escribir la nota no se pierde', await p.getAttribute('.ck-chip:text-is("Feliz")', 'aria-pressed') === 'true');
  ok('la nota sigue ahí', await p.inputValue('textarea[aria-label="Nota del día"]') === 'hola');
  ok('el foco se conserva', await p.evaluate(() => document.activeElement.textContent === 'Feliz'));
  ok('objetivos táctiles >= 44', await p.evaluate(() => [...document.querySelectorAll('.ck-today button,.ck-nav')].every(x => x.getBoundingClientRect().height >= 43.5)));
  await wide('ella-registro');
  await p.tap('.ck-act button:text("Hoy me bajó")'); await p.waitForTimeout(500);
  ok('aparece Deshacer', await p.isVisible('.ck-undo button'));
  await wide('ella-deshacer');
  await p.tap('.ck-undo button'); await p.waitForTimeout(400);
  ok('Deshacer borra el inicio', await p.evaluate(() => window.__writes.some(w => w[0] === 'delete' && w[1] === 'cycle_days')));
  ok('Deshacer desaparece', !await p.isVisible('.ck-undo button'));

  await go('cy=me&d=2');
  await p.tap('.ck-act button:text("Ya se me quitó")'); await p.waitForTimeout(500);
  await p.tap('.ck-undo button'); await p.waitForTimeout(400);
  ok('Deshacer el fin restaura el valor', await p.evaluate(() => { const u = window.__writes.filter(w => w[0] === 'update' && w[1] === 'cycle_days'); return u.length === 2 && u[1][2].end_date === null; }));

  await go('cy=me&d=20&p=1');
  await p.tap('.ck-today summary'); await p.fill('.ck-temp input', '36,7'); await p.tap('.ck-lh button:text("LH +")'); await p.waitForTimeout(700);
  ok('LH tras temperatura no se pierde', await p.getAttribute('.ck-lh button:text("LH +")', 'aria-pressed') === 'true');
  await wide('ella-preciso');

  await go('cy=me&d=10&horm=1');
  let t = await text();
  ok('hormonal: fase propia', t.includes('Entre periodos') && !t.includes('Sin estimación') && !t.includes('Mis aciertos'));
  await wide('hormonal');

  await go('cy=her&d=24&own=1');
  t = await text();
  ok('quien solo tocó "registrar" sigue viendo el de ella', t.includes('Cómo acompañarla') && t.includes('Registrar mi propio ciclo'));
  ok('la pareja no lee señales', !/tus señales|Tus últimos/.test(t));
  await wide('pareja');
  await p.tap('#cyT-mas'); await p.waitForTimeout(150);
  await p.tap('text=Registrar mi propio ciclo'); await p.waitForTimeout(400);
  ok('puede abrir el suyo y volver', (await text()).includes('Volver al ciclo de Concha'));

  await go('cy=her&d=12&nodays=1');
  t = await text();
  ok('ella sin fechas: no se ofrece "Hoy me bajó"', !t.includes('Hoy me bajó') && t.includes('todavía no hay fechas'));

  await go('');
  t = await text();
  ok('"tu pareja" en minúscula a media frase', t.includes('ciclo de tu pareja') || !t.includes('de Tu pareja'));

  await go('cy=me&d=12');
  await p.tap('#cyT-mas'); // ahora van en la parte Más
  await p.tap('[data-k=imp] summary');
  await p.fill('textarea[aria-label="Fechas para importar"]', '5, 6 y 7 de marzo\n05/03');
  await p.tap('text=Revisar fechas'); await p.waitForTimeout(600);
  t = await text();
  ok('importar avisa lo que no entendió', t.includes('No entendí: "05/03"') && t.includes('Guardar 1 periodo'));
  await p.tap('.cyc .list .check'); await p.waitForTimeout(200);
  ok('sin nada marcado no se puede guardar', (await text()).includes('Marca al menos una fecha'));
  await p.tap('#cyT-mas');
  await p.tap('[data-k=sig] summary'); await p.waitForTimeout(300);
  ok('teléfonos de ayuda tocables', await p.locator('.ck-tel').count() === 2);
  await wide('ella-importar');

  ok('sin errores de consola ' + JSON.stringify(errs), !errs.length);
  await b.close(); process.exit(bad ? 1 : 0);
})();
