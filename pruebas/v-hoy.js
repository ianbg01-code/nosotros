// Prueba: recuperar contraseña, pregunta plegada cuando los dos respondieron, Próxima vez dentro de Fechas, Respaldo en Ajustes.
// Servidor: python3 -m http.server 8766 (o PORT=xxxx).
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 8766, URL = 'http://localhost:' + PORT + '/?';
let bad = 0; const ok = (n, v) => { console.log((v ? 'OK    ' : 'FALLA ') + n); if (!v) bad++; };
(async () => {
  const b = await chromium.launch(), errs = [];
  const page = async (q, dev = 'iPhone 13') => {
    const c = await b.newContext({ ...devices[dev], deviceScaleFactor: 1 });
    await c.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'mock6.js'), 'utf8') }));
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    await p.goto(URL + q); await p.waitForTimeout(1500); return p;
  };
  // 1. Olvidé mi contraseña
  let p = await page('out=1');
  ok('pantalla de entrar visible', await p.isVisible('#s-auth'));
  ok('botón "Olvidé mi contraseña" visible', await p.isVisible('#forgotPass'));
  await p.click('#forgotPass'); ok('sin correo pide escribirlo', /Escribe tu correo/.test(await p.textContent('#authMsg')));
  await p.fill('#email', 'prueba@example.com'); await p.click('#forgotPass'); await p.waitForTimeout(300);
  const reset = await p.evaluate(() => window.__reset);
  ok('manda el correo con regreso a la app', reset && reset[0] === 'prueba@example.com' && /localhost/.test(reset[1]));
  ok('avisa que revise su correo', /te llegó un enlace/.test(await p.textContent('#authMsg')));
  ok('no deja mandar otro de inmediato', await p.isDisabled('#forgotPass'));
  await p.click('#authForm [data-mode=up]'); ok('en Crear cuenta se oculta', !(await p.isVisible('#forgotPass')));
  await p.context().close();
  // 2. Llega del enlace del correo: pide la nueva
  p = await page('m=home&k=1&rec=1');
  await p.waitForTimeout(800);
  ok('abre "Nueva contraseña"', await p.isVisible('#p-newpass'));
  await p.fill('#newPass', 'corta'); await p.click('#newPassForm button');
  ok('rechaza menos de 8', !(await p.evaluate(() => window.__newPass)));
  await p.fill('#newPass', 'nuevaClave123'); await p.click('#newPassForm button'); await p.waitForTimeout(1200);
  ok('guarda la nueva', (await p.evaluate(() => window.__newPass)) === 'nuevaClave123');
  ok('cierra la hoja', !(await p.isVisible('#p-newpass')));
  await p.context().close();
  // 3. Enlace vencido
  p = await page('out=1#error=access_denied&error_code=otp_expired');
  ok('enlace vencido avisa', /venció/.test(await p.textContent('#authMsg')));
  await p.context().close();
  // 4. Pregunta del día: los dos respondieron → plegada
  p = await page('m=answered');
  const listo = await p.evaluate(() => document.querySelector('#qCard').classList.contains('qListo'));
  const det = await p.evaluate(() => { const d = document.querySelector('#qCard details.qDone'); return d ? { open: d.open, txt: d.textContent } : null; });
  ok('pregunta respondida queda plegada', listo && det && !det.open);
  p.evaluate(() => { document.querySelector('#qCard details.qDone summary').click(); });
  await p.waitForTimeout(300);
  ok('se abre para ver respuestas', await p.evaluate(() => document.querySelector('#qCard details.qDone').open));
  await p.context().close();
  p = await page('m=home');
  ok('si falta alguno no se pliega', !(await p.evaluate(() => document.querySelector('#qCard').classList.contains('qListo'))));
  // 5. Próxima vez dentro de Fechas
  await p.evaluate(() => document.querySelector('[data-open=meet]').click()); await p.waitForTimeout(900);
  ok('Próxima vez abre la hoja de fechas', await p.isVisible('#p-events') && await p.isVisible('#evMeet'));
  ok('título "Nuestras fechas"', (await p.textContent('#sheetTitle')) === 'Nuestras fechas');
  ok('formulario de próxima vez presente', await p.$('#evMeet #meetForm') !== null);
  ok('lista de fechas debajo', await p.$('#p-events #eventList') !== null);
  await p.goBack(); await p.waitForTimeout(600);
  // 6. Respaldo dentro de Ajustes
  ok('ya no hay fila Respaldo en Más', await p.$('[data-open=backup]') === null);
  await p.evaluate(() => document.querySelector('[data-open=settings]').click()); await p.waitForTimeout(800);
  ok('grupo Respaldo en Ajustes', await p.$('#p-settings #sgRespaldo') !== null);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#backupBtn')]);
  ok('respaldo descarga desde Ajustes', !!(await dl.path()));
  await p.context().close();
  // Pantallas chicas: nada se sale
  p = await page('m=home&k=1', 'iPhone SE');
  await p.evaluate(() => document.querySelector('[data-open=settings]').click()); await p.waitForTimeout(800);
  ok('Ajustes sin desborde en SE', await p.evaluate(() => document.querySelector('#sheet').scrollWidth <= innerWidth + 1));
  await p.screenshot({ path: '/tmp/claude-0/s/484424711690/scratchpad/v-hoy-se.png', fullPage: false });
  await p.context().close();
  console.log('errores de consola:', errs); if (errs.length) bad++;
  console.log(bad ? 'RESULTADO: ' + bad + ' fallas' : 'RESULTADO: todo OK');
  await b.close(); process.exit(bad ? 1 : 0);
})();
