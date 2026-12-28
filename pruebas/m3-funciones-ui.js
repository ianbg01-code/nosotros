// Mejoras de funciones (m3): red, deshacer, confirmaciones, cuentas, respaldo y voz. Servidor en :8766.
const { chromium, devices } = require('playwright'); const fs = require('fs');
const mock = fs.readFileSync(__dirname + '/mock6.js', 'utf8')
  // Registra update y delete, y permite hacer fallar la red solo en las tablas de window.__failT.
  .replace('update(){return api},delete(){return api}', "update(row){window.__writes.push(['update',table,row]);return api},delete(){window.__writes.push(['delete',table,{}]);return api}")
  .replace('then(r){if(netDown())', "then(r){if((window.__failT||(new URLSearchParams(location.search).get('ft')||'').split(',')).includes(table))return Promise.resolve(netErr).then(r);if(netDown())");
let fails = 0;
const ok = (name, cond) => { console.log((cond ? 'OK   ' : 'FALLA ') + name); if (!cond) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const errs = [];
  const open = async q => {
    const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, permissions: [] , acceptDownloads: true });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: mock }));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    p.dialogs = []; p.accept = true;
    p.on('dialog', d => { p.dialogs.push(d.message()); p.accept ? d.accept() : d.dismiss(); });
    await p.goto('http://localhost:8766/?' + q); await p.waitForTimeout(1300);
    return p;
  };
  const sheet = async (p, id) => { await p.evaluate(i => { const x = document.querySelector('[data-open=' + i + ']'); if (x) x.click(); }, id); await p.waitForTimeout(700); };
  const writes = p => p.evaluate(() => window.__writes.map(w => w[0] + ':' + w[1]));
  const clear = p => p.evaluate(() => window.__writes.length = 0);
  const text = (p, s) => p.evaluate(x => document.querySelector(x).innerText, s);

  let p = await open('m=home&k=1&ft=walks');
  await sheet(p, 'paseos');
  let t = await text(p, '#p-paseos');
  ok('fallo de red: no dice "preparando" y ofrece reintentar', t.includes('Revisa tu conexión') && !t.includes('preparando') && t.includes('Reintentar'));
  await p.evaluate(() => { window.__failT = []; });
  await p.click('#p-paseos .retryBtn'); await p.waitForTimeout(1500);
  ok('reintentar carga los paseos', (await text(p, '#p-paseos')).includes('Café del parque'));
  await p.evaluate(() => { window.__failT = ['walks']; window.__rt[0](); }); await p.waitForTimeout(900);
  t = await text(p, '#p-paseos');
  ok('fallo posterior: conserva lo que ya había', t.includes('Café del parque') && !t.includes('preparando'));
  await p.context().close();

  p = await open('m=home&k=1');
  await sheet(p, 'vales'); await clear(p);
  await p.click('#p-vales >> text=Canjear'); await p.waitForTimeout(300);
  ok('canjear muestra Deshacer sin guardar aún', (await text(p, '#p-vales')).includes('falta cumplirlo') && await p.isVisible('#undoBar button') && !(await writes(p)).length);
  await p.click('#undoBar button'); await p.waitForTimeout(400);
  ok('deshacer regresa el vale', await p.isVisible('#p-vales >> text=Canjear') && !(await writes(p)).length);
  await p.click('#p-vales >> text=Canjear'); await p.waitForTimeout(5600);
  ok('pasados 5 s se guarda el canje', (await writes(p)).includes('update:vouchers'));

  await sheet(p, 'consuelo'); await clear(p); p.accept = false;
  await p.click('#p-consuelo [aria-label^="Quitar de la caja"]'); await p.waitForTimeout(300);
  ok('consuelo pide confirmación', p.dialogs.length && !(await writes(p)).length);
  for (const [id, sel] of [['quiz', '#p-quiz [aria-label^="Quitar pregunta"]'], ['voz', '#p-voz [aria-label="Borrar mensaje"]']]) {
    await sheet(p, id); await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));
    const n = p.dialogs.length; await p.click(sel); await p.waitForTimeout(300);
    ok(id + ' pide confirmación', p.dialogs.length === n + 1 && !(await writes(p)).length);
  }
  p.accept = true;

  await sheet(p, 'ahorro'); await clear(p);
  await p.fill('#p-ahorro .box input >> nth=0', '100'); await p.click('#p-ahorro .box form button >> nth=0'); await p.waitForTimeout(500);
  ok('aporte: el campo se limpia (la hoja se puede repintar)', await p.inputValue('#p-ahorro .box input >> nth=0') === '' && (await writes(p)).includes('insert:goal_adds'));
  ok('meta ajena sin botón de borrar', await p.locator('#p-ahorro [aria-label^="Quitar meta"]').count() === 1);
  ok('hay lista de aportes', (await text(p, '#p-ahorro')).includes('Aportes (2)'));

  await sheet(p, 'tradiciones'); await clear(p);
  await p.click('#p-tradiciones .undoLink'); await p.waitForTimeout(300);
  ok('tradición se puede desmarcar', (await writes(p)).includes('delete:tradition_done'));
  await sheet(p, 'recetas'); await clear(p);
  await p.click('#p-recetas .undoLink'); await p.waitForTimeout(300);
  ok('cocinada de hoy se puede deshacer', (await writes(p)).includes('delete:recipe_cooks'));

  // lista compartida
  await p.evaluate(() => { document.querySelector('#closeSheet').click(); }); await p.waitForTimeout(700);
  await p.evaluate(() => { document.querySelector('#tabbar [data-view=plans]').click(); document.querySelector('[data-pane=lista], [data-seg=lista]')?.click(); }); await p.waitForTimeout(600);
  await clear(p);
  const n0 = await p.locator('#shopList li').count();
  await p.evaluate(() => document.querySelector('#shopList [aria-label^="Borrar "]').click()); await p.waitForTimeout(200);
  ok('borrar un artículo lo quita de la vista', await p.locator('#shopList li').count() === n0 - 1 && !(await writes(p)).length);
  await p.click('#undoBar button'); await p.waitForTimeout(200);
  ok('deshacer lo regresa', await p.locator('#shopList li').count() === n0);
  await p.evaluate(() => document.querySelector('#shopList [aria-label^="Borrar "]').click()); await p.waitForTimeout(5500);
  ok('pasado el tiempo se borra', (await writes(p)).includes('delete:plans'));

  // cuentas: 100.01 a mitades debe verse igual desde los dos lados
  await p.context().close();
  p = await open('m=home&k=1');
  await sheet(p, 'money');
  t = await text(p, '#p-money');
  ok('cuentas: dice quién debe lo de "todo"', t.includes('lo debes tú') && t.includes('Ya saldados (1)'));
  await clear(p); await p.click('#settleBtn'); await p.waitForTimeout(300);
  ok('saldar confirma con cuántos gastos', /Marcar 2 gastos como saldados/.test(p.dialogs.at(-1)));
  await p.evaluate(() => document.querySelector('#moneyOldBox').open = true);
  await clear(p); await p.click('#moneyOld >> text=Reabrir'); await p.waitForTimeout(300);
  ok('reabrir un saldado', (await writes(p)).includes('update:expenses'));
  await sheet(p, 'settings');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#backupBtn')]);
  const j = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  ok('respaldo incluye las funciones nuevas', j.vales?.length && j.paseos?.length && j.recetas?.length && j.metas?.length && j.manuales?.length && j.tradiciones?.length);
  ok('respaldo sin Privado', !JSON.stringify(j).includes('privada') && !JSON.stringify(j).includes('Esta noche'));
  await p.context().close();

  // voz: doble toque y cerrar la hoja apagan el micrófono
  p = await open('m=home&k=1');
  await p.evaluate(() => { window.__tracks = []; const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async c => { const s = await g(c); await new Promise(r => setTimeout(r, 300)); window.__tracks.push(...s.getTracks()); return s; }; });
  await sheet(p, 'voz');
  await p.evaluate(() => { const x = document.querySelector('#p-voz .voiceBox button'); x.click(); x.click(); }); await p.waitForTimeout(900);
  ok('doble toque: una sola grabación', await p.evaluate(() => window.__tracks.length === 1 && window.__tracks[0].readyState === 'live'));
  await p.evaluate(() => document.querySelector('#closeSheet').click()); await p.waitForTimeout(900);
  ok('cerrar la hoja apaga el micrófono', await p.evaluate(() => window.__tracks.every(x => x.readyState === 'ended')));
  await sheet(p, 'voz');
  ok('lo grabado se descarta', await p.evaluate(() => document.querySelector('#p-voz audio').hidden && document.querySelector('#p-voz .voiceBox button').textContent.includes('Grabar')));

  ok('sin errores de página', !errs.length); if (errs.length) console.log(errs);
  await b.close(); process.exit(fails ? 1 : 0);
})();
