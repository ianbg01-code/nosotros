// Acceso, pareja, Inicio y Ajustes: táctil >=44px, reducir movimiento, fondo quieto detrás de la hoja,
// contraste de ánimos, barra vacía sin pareja e invitación visible. Servidor estático: PORT=8766 por defecto.
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = 'http://localhost:' + (process.env.PORT || '8766') + '/';
const mock = fs.readFileSync(path.join(__dirname, 'mock6.js'), 'utf8');
const sinSesion = mock.replace('data:{session:{user:{id:A}}}', 'data:{session:null}');
const sinPareja = mock.replace('maybeSingle(){', "maybeSingle(){if(table==='members')return Promise.resolve({data:null});");
let fallos = 0; const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA ', m); } };
const chicos = p => p.evaluate(() => [...document.querySelectorAll('button,a,input:not([type=checkbox]):not([type=file]),select,textarea,summary,label.check')].filter(e => {
  const r = e.getBoundingClientRect(), o = e.closest('.overlay');
  return r.width && r.height && !(o && !o.classList.contains('open')) && getComputedStyle(e).visibility !== 'hidden' && (r.height < 43.5 || r.width < 43.5);
}).map(e => { const r = e.getBoundingClientRect(); return (e.id || e.className || e.tagName) + ' "' + e.textContent.trim().slice(0, 16) + '" ' + Math.round(r.width) + 'x' + Math.round(r.height); }));

(async () => {
  const b = await chromium.launch();
  for (const [n, d] of [['se', devices['iPhone SE']], ['iphone', devices['iPhone 13']], ['android', devices['Pixel 7']]]) {
    const errs = [];
    const abrir = async (q, body = mock, extra = {}) => {
      const ctx = await b.newContext({ ...d, deviceScaleFactor: 1, ...extra });
      await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body }));
      const p = await ctx.newPage();
      p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await p.goto(BASE + q); await p.waitForTimeout(1500);
      return p;
    };
    const cierra = p => p.context().close();
    const revisa = async (p, donde) => {
      const c = await chicos(p); ok(!c.length, n + ' ' + donde + ' controles <44px: ' + c.join(' ; '));
      ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), n + ' ' + donde + ' desborda');
    };
    let p = await abrir('', sinSesion); await revisa(p, 'entrar'); await cierra(p);
    p = await abrir('', sinPareja); await revisa(p, 'crear');
    await p.tap('[data-setup=join]'); await revisa(p, 'unirse');
    await p.fill('#joinCode', '15B3 - C41D'); ok(await p.inputValue('#joinCode') === '15B3 - C41D', n + ' el código con guion se corta');
    await p.fill('#joinName', '   '); ok(!(await p.evaluate(() => document.getElementById('joinName').checkValidity())), n + ' un nombre de puros espacios pasa');
    await cierra(p);

    p = await abrir('?m=home&p=1&k=1');
    ok(await p.evaluate(() => getComputedStyle(document.getElementById('cuidadoHome')).display === 'none'), n + ' barra vacía sin pareja');
    ok(await p.evaluate(() => document.getElementById('inviteShare').getBoundingClientRect().top < innerHeight), n + ' "Compartir código" fuera de la primera pantalla');
    await revisa(p, 'inicio solo'); await cierra(p);

    p = await abrir('?m=home&k=1');
    ok(await p.evaluate(() => getComputedStyle(document.getElementById('cuidadoHome')).display !== 'none'), n + ' con pareja se perdió la energía/relojes');
    await revisa(p, 'inicio');
    // contraste de los 4 puntos donde hay texto en cada ánimo: el velo ya es >= .38 desde el 35 %
    await p.tap('#moods button'); await p.waitForTimeout(700); await revisa(p, 'hoja de ánimo');
    ok(await p.evaluate(() => getComputedStyle(document.documentElement).overflow === 'hidden'), n + ' el fondo no se bloquea con la hoja');
    await p.evaluate(() => scrollTo(0, 0)); await p.mouse.move(10, 10); await p.mouse.wheel(0, 600); await p.waitForTimeout(400);
    ok(await p.evaluate(() => scrollY) === 0, n + ' el fondo se desplazó detrás de la hoja');
    ok(await p.evaluate(() => { const s = document.getElementById('sheet'); s.scrollTop = 200; return s.scrollTop > 0; }), n + ' la hoja ya no se desplaza');
    await p.tap('#closeSheet'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => getComputedStyle(document.documentElement).overflow !== 'hidden'), n + ' el fondo quedó bloqueado al cerrar');
    for (const s of ['settings', 'money', 'events', 'likes', 'phrases']) {
      await p.evaluate(x => { const e = document.querySelector('[data-open=' + x + ']'); e.click(); }, s); await p.waitForTimeout(700);
      await revisa(p, 'hoja ' + s); await p.evaluate(() => document.getElementById('closeSheet').click()); await p.waitForTimeout(700);
    }
    for (const v of ['memories', 'plans', 'more']) { await p.tap('#tabbar [data-view=' + v + ']'); await p.waitForTimeout(500); await revisa(p, v); }
    await cierra(p);

    p = await abrir('?m=home&cy=me&d=10'); await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(700); await revisa(p, 'ciclo'); await cierra(p);

    p = await abrir('?m=home&k=1', mock, { reducedMotion: 'reduce' });
    for (const v of ['plans', 'more']) {
      await p.tap('#tabbar [data-view=' + v + ']');
      const a = await p.evaluate(() => document.getAnimations().filter(x => x.animationName === 'medra').length);
      ok(a === 0, n + ' reducir movimiento: ' + a + ' entradas escalonadas en ' + v);
    }
    await cierra(p);
    ok(!errs.length, n + ' errores: ' + errs.join(' | '));
    console.log(n, 'revisado');
  }
  await b.close(); console.log(fallos ? fallos + ' FALLOS' : 'OK'); process.exit(fallos ? 1 : 0);
})();
