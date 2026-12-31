// Tarjeta del día en el calendario del ciclo: relación y pastilla desde un día pasado.
// Mock (mock6.js) con window.__writes. Servidor en http://localhost:8766 (python3 -m http.server 8766).
const { chromium, devices } = require('playwright'); const fs = require('fs');
const out = __dirname + '/shots-hoy'; fs.mkdirSync(out, { recursive: true });
const MX = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Monterrey' });
const hoyMX = MX.format(new Date());
// Primer día del mes actual: siempre pasado (o hoy), así que queda tocable para todos.
const DIA = hoyMX.slice(0, 7) + '-01';
let fallos = 0;
const check = (ok, msg) => { console.log((ok ? 'OK    ' : 'FALLA ') + msg); if (!ok) fallos++; };

async function abrir(b, q, dev = 'Pixel 7') {
  const ctx = await b.newContext({ ...devices[dev], deviceScaleFactor: 1 });
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8766/?m=home&' + q); await p.waitForTimeout(1500);
  await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(600);
  return { ctx, p, errs };
}
// Toca el primer día pasado (enabled) del mes actual.
const tocarPasado = p => p.evaluate(() => [...document.querySelectorAll('button.ck-d')].filter(x => !x.disabled)[0]?.click());
const escrituras = p => p.evaluate(() => (window.__writes || []).map(w => [w[0], w[1], w[2]]));
const esperar = p => p.waitForTimeout(500);

(async () => {
  const b = await chromium.launch();

  // 1) Ella (cy=me) toca un día pasado y anota relación con protección.
  {
    const { ctx, p, errs } = await abrir(b, 'cy=me&d=12');
    await tocarPasado(p); await esperar(p);
    check(await p.evaluate(() => !!document.querySelector('.ck-today [data-fk="dday-tg-rel"]')), 'ella: la tarjeta del día trae "Anotar relación"');
    await p.evaluate(() => document.querySelector('[data-fk="dday-tg-rel"]').click()); await esperar(p);
    await p.evaluate(() => document.querySelector('[data-fk="dday-prot-condon"]').click()); await esperar(p);
    await p.evaluate(() => document.querySelector('[data-fk="dday-save-rel"]').click()); await esperar(p);
    const w = await escrituras(p);
    check(w.some(x => x[0] === 'insert' && x[1] === 'intimacy' && x[2].day === DIA), 'ella: anotar relación hace insert en intimacy con ese day (' + DIA + ')');
    check(errs.length === 0, 'ella: sin errores de consola ' + JSON.stringify(errs));
    await ctx.close();
  }

  // 2) Pareja (cy=her) con permiso: relación y pastilla en un día pasado.
  {
    const { ctx, p, errs } = await abrir(b, 'cy=her&d=12&pl=1');
    await tocarPasado(p); await esperar(p);
    const sinCiclo = await p.evaluate(() => [...document.querySelectorAll('.ck-today .ck-act button')].map(x => x.textContent));
    check(sinCiclo.includes('Empezó este día'), 'pareja con permiso: ve "Empezó este día"');
    await p.evaluate(() => document.querySelector('[data-fk="dday-tg-rel"]').click()); await esperar(p);
    await p.evaluate(() => document.querySelector('[data-fk="dday-save-rel"]').click()); await esperar(p);
    await p.evaluate(() => document.querySelector('[data-fk="dday-tg-ec"]').click()); await esperar(p);
    await p.evaluate(() => document.querySelector('[data-fk="dday-save-ec"]').click()); await esperar(p);
    const w = await escrituras(p);
    check(w.some(x => x[0] === 'insert' && x[1] === 'intimacy' && x[2].day === DIA), 'pareja con permiso: relación en intimacy con ese day');
    check(w.some(x => x[0] === 'insert' && x[1] === 'ec_doses' && String(x[2].taken_at).slice(0, 10) === DIA), 'pareja con permiso: pastilla en ec_doses con taken_at de ese día');
    check(errs.length === 0, 'pareja con permiso: sin errores de consola ' + JSON.stringify(errs));
    await ctx.close();
  }

  // 3) Pareja sin permiso: días tocables, relación y pastilla sí; sin Empezó/Terminó.
  {
    const { ctx, p, errs } = await abrir(b, 'cy=her&d=12&pl=0');
    const tocables = await p.evaluate(() => [...document.querySelectorAll('button.ck-d')].filter(x => !x.disabled).length);
    check(tocables > 0, 'pareja sin permiso: hay días pasados tocables (' + tocables + ')');
    await tocarPasado(p); await esperar(p);
    const botones = await p.evaluate(() => [...document.querySelectorAll('.ck-today .ck-act button')].map(x => x.textContent));
    check(!botones.some(t => /Empezó|Terminó/.test(t)), 'pareja sin permiso: no aparecen Empezó/Terminó ' + JSON.stringify(botones));
    check(await p.evaluate(() => !!document.querySelector('[data-fk="dday-tg-rel"]') && !!document.querySelector('[data-fk="dday-tg-ec"]')), 'pareja sin permiso: aparecen relación y pastilla');
    await p.evaluate(() => document.querySelector('[data-fk="dday-tg-ec"]').click()); await esperar(p);
    await p.evaluate(() => document.querySelector('[data-fk="dday-save-ec"]').click()); await esperar(p);
    const w = await escrituras(p);
    check(w.some(x => x[0] === 'insert' && x[1] === 'ec_doses' && String(x[2].taken_at).slice(0, 10) === DIA), 'pareja sin permiso: pastilla en ec_doses con taken_at de ese día');
    check(errs.length === 0, 'pareja sin permiso: sin errores de consola ' + JSON.stringify(errs));
    await ctx.close();
  }

  // 4) Pareja sin permiso: los días futuros siguen sin tocarse.
  {
    const { ctx, p, errs } = await abrir(b, 'cy=her&d=12&pl=0');
    const futuros = await p.evaluate(() => { const hoy = document.querySelector('.ck-d.now'); if (!hoy) return -1; let n = 0, s = hoy.nextElementSibling; while (s) { if (s.matches('button.ck-d') && !s.disabled) n++; s = s.nextElementSibling; } return n; });
    check(futuros === 0, 'pareja sin permiso: días futuros sin tocar (' + futuros + ')');
    check(errs.length === 0, 'pareja sin permiso (futuros): sin errores ' + JSON.stringify(errs));
    await ctx.close();
  }

  // 5) Sin tablas (e=1): la tarjeta abre, no hay opciones y nada truena.
  {
    const { ctx, p, errs } = await abrir(b, 'cy=her&d=12&pl=1&e=1');
    await tocarPasado(p); await esperar(p);
    check(await p.evaluate(() => !document.querySelector('[data-fk="dday-tg-rel"]') && !document.querySelector('[data-fk="dday-tg-ec"]')), 'e=1: no aparecen las opciones de relación ni pastilla');
    check(await p.evaluate(() => document.querySelectorAll('.ck-today').length > 0), 'e=1: la tarjeta del día sigue ahí');
    const e1 = errs.filter(x => !/relation does not exist|preparando|Failed to load resource/.test(x));
    check(e1.length === 0, 'e=1: sin errores de consola ' + JSON.stringify(e1));
    await ctx.close();
  }

  // Capturas para revisar la tarjeta del día en Pixel 7 e iPhone SE.
  for (const dev of ['Pixel 7', 'iPhone SE']) {
    const { ctx, p } = await abrir(b, 'cy=her&d=12&pl=0', dev);
    await tocarPasado(p); await esperar(p);
    await p.evaluate(() => document.querySelector('[data-fk="dday-tg-rel"]')?.click()); await esperar(p);
    await p.locator('.ck-today').screenshot({ path: out + '/cal-anota-' + dev.replace(/\s/g, '') + '.png' });
    await ctx.close();
  }

  await b.close();
  console.log(fallos ? 'FALLA (' + fallos + ')' : 'TODO OK');
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.log('FALLA ' + e.message); process.exit(1); });
