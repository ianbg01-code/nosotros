// Verificación de Inicio, corazón "Hoy" y Ciclo: responder al primer toque, toasts con icono, accesos sin repetir,
// foco del ánimo, ajustes del ciclo que se actualizan con la casilla enfocada y privacidad de la pareja.
// Servidor del repo en :8766 (o PORT=xxxx).
const { chromium, devices } = require('playwright'); const fs = require('fs');
const BASE = 'http://localhost:' + (process.env.PORT || 8766) + '/';
// El mock normal no guarda; aquí los ajustes del ciclo sí, para ver que la pantalla cambie.
const mock = fs.readFileSync(__dirname + '/mock6.js', 'utf8').replace("upsert(row){return w('upsert',row)}",
  "upsert(row){if(table==='cycle_settings'&&T.cycle_settings[0])Object.assign(T.cycle_settings[0],row);return w('upsert',row)}");
(async () => {
  const b = await chromium.launch(); let bad = 0; const errs = [];
  const ok = (name, v) => { console.log((v ? 'OK    ' : 'FALLA ') + name); if (!v) bad++; };
  for (const [dev, nombre] of [[devices['iPhone SE'], 'se'], [devices['iPhone 13'], 'iphone'], [devices['Pixel 7'], 'android']]) {
    const ctx = await b.newContext({ ...dev, deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: mock }));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    const go = async q => { await p.goto(BASE + '?' + q); await p.waitForTimeout(1300); };
    const toast = () => p.evaluate(() => ({ t: document.getElementById('toast').textContent, ic: !!document.querySelector('#toast .tIc') }));

    await go('m=home&k=1');
    ok(nombre + ': Vales no se repite en accesos cuando ya está el boleto', await p.evaluate(() => !document.getElementById('valesHome').hidden && !document.querySelector('.accesos [data-open=vales]')));
    await p.fill('#qCard textarea', 'Que me escuchas'); await p.tap('#qCard button[type=submit]'); await p.waitForTimeout(500);
    ok(nombre + ': "Responder" manda al primer toque', await p.evaluate(() => window.__writes.some(w => w[1] === 'answers')));
    await p.tap('#pings .ping:not(.pingAll)'); await p.waitForTimeout(300);
    let t = await toast(); ok(nombre + ': toast del toque con icono y sin emoji', t.ic && t.t.startsWith('Enviado: ') && !/\p{Extended_Pictographic}/u.test(t.t));
    await p.tap('#moods button'); await p.waitForTimeout(600); await p.goBack(); await p.waitForTimeout(800);
    ok(nombre + ': Atrás cierra el ánimo y el foco vuelve a tu ficha', await p.evaluate(() => document.getElementById('overlay').hidden && document.activeElement.matches('#moods button')));
    await p.tap('#hoyBtn'); await p.waitForTimeout(700);
    ok(nombre + ': en Hoy cada toque usa su icono', await p.evaluate(() => [...document.querySelectorAll('.hoyItem')].find(x => x.textContent.includes('Beso')).querySelector('use').getAttribute('href') === '#i-kiss'));

    await go('m=home&cy=me&d=20&p=1');
    await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(400);
    await p.tap('.ck-today summary'); await p.waitForTimeout(300);
    await p.tap('#cyT-mas'); await p.waitForTimeout(200); // lo de ella (temperatura, historial, ajustes) va en la parte Más
    await p.evaluate(() => { document.querySelector('[data-k=set] > summary').click(); }); await p.waitForTimeout(300);
    ok(nombre + ': segmentos del ciclo sin texto salido', await p.evaluate(() => [...document.querySelectorAll('.cyc .seg button')].every(x => x.scrollWidth <= x.clientWidth + 1)));
    ok(nombre + ': "911" mide al menos 44 px de ancho', await p.evaluate(() => { document.querySelector('[data-k=sig] > summary').click(); return true; }) && await p.waitForTimeout(300).then(() => p.evaluate(() => [...document.querySelectorAll('.ck-tel')].every(x => x.getBoundingClientRect().width >= 43.5))));
    const n = () => p.evaluate(() => document.querySelectorAll('[data-k=set] label').length);
    const antes = await n(), casilla = p.locator('[data-k=set] label:has-text("Compartir mi calendario") input');
    await casilla.focus(); await p.keyboard.press('Space'); await p.waitForTimeout(900);
    ok(nombre + ': al dejar de compartir se quitan las opciones aunque la casilla siga enfocada', await n() < antes);
    ok(nombre + ': aviso de guardado con icono', (await toast()).ic);

    await go('m=home&k=1&cy=her&d=12&pl=1');
    await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(400);
    await p.tap('#cyT-mas'); await p.waitForTimeout(200);
    for (const s of await p.locator('#cycleMore details > summary').all()) { await s.tap(); await p.waitForTimeout(150); }
    const txt = await p.evaluate(() => document.getElementById('cycleBody').textContent + document.getElementById('cycleMore').textContent);
    ok(nombre + ': la pareja no ve temperatura, LH ni moco', !/temperatura|\bLH\b|moco|°C/i.test(txt));
    ok(nombre + ': se aclara que no es anticonceptivo', /No es un método anticonceptivo/.test(txt));
    await ctx.close();
  }
  ok('sin errores de consola ' + JSON.stringify(errs), !errs.length);
  await b.close(); process.exit(bad ? 1 : 0);
})();
