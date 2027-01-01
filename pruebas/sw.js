// Service worker: con señal sirve lo nuevo; sin señal abre con la copia guardada. Requiere el servidor en :8766.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ serviceWorkers: 'allow' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8766/'); await p.waitForTimeout(1500);
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(1500);
  const cached = await p.evaluate(async () => (await (await caches.open((await caches.keys()).find(k => k.startsWith('nosotros-shell-')))).keys()).map(r => new URL(r.url).pathname));
  await ctx.setOffline(true);
  let offline;
  try { await p.reload({ timeout: 8000 }); await p.waitForTimeout(1200); offline = { title: await p.title(), scripts: await p.evaluate(() => typeof document.getElementById('s-home')), errs }; }
  catch (e) { offline = 'FALLÓ: ' + e.message.slice(0, 80); }
  console.log({ cachedCount: cached.length, hasApp: cached.includes('/app.js'), hasCuidado2: cached.includes('/cuidado2.js'), offline });
  await b.close();
})();
