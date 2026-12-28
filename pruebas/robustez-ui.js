// Pruebas de robustez de la UI con Supabase simulado (mock6.js).
// Uso: PORT=8766 node pruebas/robustez-ui.js   (sirve el repo antes con: python3 -m http.server $PORT)
// Cubre: reintento de boot con error de red (A3), botón Reintentar, backoff del realtime (A2),
// reconexión al volver la red, render diferido con texto sin guardar (A4), racha que conserva su valor (A8),
// respaldo de miniatura con aviso (A6), aria-current de la barra (B7), alt del visor (B5) y aviso de "Entre tú y yo" (C6).
const { chromium, devices } = require('playwright');
const path = require('path');
const PORT = process.env.PORT || 8766;
const BASE = `http://localhost:${PORT}/`;
const MOCK = require('fs').readFileSync(path.join(__dirname, 'mock6.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

let bad = 0; const lines = []; const consoleErrs = [];
function check(name, ok, extra = '') { lines.push(`${ok ? 'OK   ' : 'FALLA'} ${name}${extra ? ' — ' + extra : ''}`); if (!ok) bad++; }

async function open(browser, query) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
  const p = await ctx.newPage();
  p.on('pageerror', e => consoleErrs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') consoleErrs.push(m.text()); });
  await p.goto(BASE + '?' + query);
  return { ctx, p };
}
const visible = (p, id) => p.evaluate(i => !document.getElementById(i).hidden, id);
const text = (p, sel) => p.textContent(sel);

(async () => {
  const browser = await chromium.launch();
  try {
    // 1) A3: dos fallos de red seguidos y luego responde: el reintento automático entra sin pantalla de error.
    {
      const { ctx, p } = await open(browser, 'm=home&net=2');
      await sleep(6000);
      check('A3 reintento automático de boot tras 2 fallos de red', await visible(p, 's-home') && !(await visible(p, 's-error')), `s-home=${await visible(p, 's-home')}`);
      await ctx.close();
    }
    // 2) A3: si los reintentos también fallan, aparece s-error y el botón Reintentar vuelve a cargar.
    {
      const { ctx, p } = await open(browser, 'm=home&net=99');
      await sleep(6500);
      const errShown = await visible(p, 's-error');
      check('A3 tras reintentos fallidos muestra s-error', errShown);
      check('A3 s-error tiene texto de red', /internet|conexi/i.test(await text(p, '#errorText')), await text(p, '#errorText'));
      await p.evaluate(() => { window.__netFail = 0; });
      await p.tap('#retry');
      await sleep(1500);
      check('A3 el botón Reintentar vuelve a llamar boot() y entra', await visible(p, 's-home'));
      await ctx.close();
    }
    // 3) A2: con realtime caído el reintento crece (3 s, 6 s, 12 s…) en vez de cada 3 s fijos.
    {
      const { ctx, p } = await open(browser, 'm=home&rt=1');
      await sleep(2000); const a = await p.evaluate(() => window.__subs);
      await sleep(4000); const b = await p.evaluate(() => window.__subs);
      await sleep(6000); const c = await p.evaluate(() => window.__subs);
      check('A2 backoff: 1 intento al inicio, 2 a los ~4 s, 3 a los ~10 s', a === 1 && b === 2 && c === 3, `subs ${a} → ${b} → ${c}`);
      // 4) A2: sin red no reintenta; al volver 'online' reconecta de inmediato.
      await ctx.setOffline(true);
      await sleep(1000); const off0 = await p.evaluate(() => window.__subs);
      await sleep(10000); const off1 = await p.evaluate(() => window.__subs);
      check('A2 sin red no reintenta en bucle', off1 - off0 <= 1, `subs ${off0} → ${off1} (offline 10 s)`);
      await ctx.setOffline(false);
      await sleep(1500); const on1 = await p.evaluate(() => window.__subs);
      check('A2 evento online reconecta de inmediato', on1 > off1, `subs ${off1} → ${on1}`);
      await ctx.close();
    }
    // 5) A4: con texto sin guardar en una hoja, un refresco de datos no pisa lo escrito.
    {
      const { ctx, p } = await open(browser, 'm=home');
      await sleep(1200);
      await p.evaluate(() => document.querySelector('[data-open=frasco]').click());
      await sleep(600);
      await p.fill('#p-frasco input', 'Texto sin guardar');
      await p.evaluate(() => window.__rt.forEach(h => h({})));
      await sleep(1500);
      check('A4 el refresco no borra el texto con foco en la hoja', (await p.inputValue('#p-frasco input')) === 'Texto sin guardar');
      await p.tap('#closeSheet');
      await sleep(900);
      check('A4 al cerrar la hoja se cierra limpio (el render pendiente corre)', await p.evaluate(() => document.getElementById('overlay').hidden));
      await ctx.close();
    }
    // 6) A8: si la racha falla, se conserva el valor anterior (no 0).
    {
      const { ctx, p } = await open(browser, 'm=home');
      await sleep(1200);
      const before = await text(p, '#streakN');
      await p.evaluate(() => { window.__stFail = true; window.__rt.forEach(h => h({})); });
      await sleep(1500);
      const after = await text(p, '#streakN');
      check('A8 la racha conserva su valor si rpc("streak") falla', before === '5 días' && after === '5 días', `antes "${before}", después "${after}"`);
      await ctx.close();
    }
    // 7) A6: si la miniatura no se sube, se reintenta con la foto grande y se avisa con un toast discreto.
    {
      const { ctx, p } = await open(browser, 'm=home&tf=1');
      await sleep(1200);
      await p.evaluate(() => document.querySelector('[data-open=photoAdd]').click());
      await sleep(600);
      await p.setInputFiles('#photoFile', path.join(__dirname, '..', 'icons', 'icon-192.png'));
      await p.fill('#photoDate', '2026-12-01');
      await p.tap('#photoSave');
      await sleep(4500);
      const ups = await p.evaluate(() => window.__uploads.filter(x => x.endsWith('_t.jpg')).length);
      check('A6 la miniatura falla una vez y se vuelve a subir con la foto grande', ups === 2, `subidas de miniatura: ${ups}`);
      check('A6 aviso discreto de respaldo', /respaldo/.test(await text(p, '#toast')), await text(p, '#toast'));
      await ctx.close();
    }
    // 8) B7: aria-current="page" solo en la pestaña activa.
    {
      const { ctx, p } = await open(browser, 'm=home');
      await sleep(1000);
      await p.tap('#tabbar [data-view=more]');
      await sleep(400);
      const more = await p.getAttribute('#tabbar [data-view=more]', 'aria-current');
      const home = await p.getAttribute('#tabbar [data-view=home]', 'aria-current');
      check('B7 aria-current pasa a Más y se quita de Inicio', more === 'page' && home === null, `más="${more}", inicio=${home}`);
      await ctx.close();
    }
    // 9) B5: el visor de foto tiene alt descriptivo.
    {
      const { ctx, p } = await open(browser, 'm=home');
      await sleep(1000);
      const alt = await p.getAttribute('#viewImg', 'alt');
      check('B5 el visor de foto no tiene alt vacío', !!alt && alt.trim().length > 0, `alt="${alt}"`);
      await ctx.close();
    }
    // 10) C6: el aviso de "Entre tú y yo" es genérico; los demás ánimos siguen igual.
    {
      const { ctx, p } = await open(browser, 'm=home');
      await sleep(1000);
      await p.tap('#moods button.mood');
      await sleep(500);
      const privK = await p.evaluate(() => {
        const d = [...document.querySelectorAll('#moodGrid details')].find(x => x.querySelector('summary').textContent.includes('Entre tú y yo'));
        d.open = true; return d.querySelector('.pick').dataset.k;
      });
      await p.tap(`.pick[data-k="${privK}"]`);
      await sleep(900);
      const n1 = await p.evaluate(() => window.__notify[window.__notify.length - 1]);
      check('C6 aviso de "Entre tú y yo" genérico', n1 === 'Te mandó algo 💌', `cuerpo="${n1}"`);
      await p.tap('#moods button.mood');
      await sleep(500);
      const normK = await p.evaluate(() => document.querySelector('#moodGrid .pick').dataset.k);
      await p.tap(`.pick[data-k="${normK}"]`);
      await sleep(900);
      const n2 = await p.evaluate(() => window.__notify[window.__notify.length - 1]);
      check('C6 el resto de ánimos tampoco dice cuál', n2 === 'Cambió su ánimo 💭', `cuerpo="${n2}"`);
      await ctx.close();
    }
  } catch (e) {
    lines.push('ERROR en la prueba: ' + e.message); bad++;
  } finally {
    await browser.close();
  }
  console.log(lines.join('\n'));
  console.log('errores de consola:', JSON.stringify(consoleErrs));
  if (consoleErrs.length) bad++;
  console.log(bad ? `RESULTADO: ${bad} fallo(s)` : 'RESULTADO: todo OK');
  process.exit(bad ? 1 : 0);
})();
