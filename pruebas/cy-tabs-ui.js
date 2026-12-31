// Prueba del selector de 3 partes de Ciclo (cy-tabs.js): Ciclo · Intimidad · Más.
// Requiere el servidor en PUERTO (8766). Capturas en el scratchpad (CAPTURAS): cytabs-<telefono>-*.png.
// Imprime OK/FALLA y "TODO OK"; exit 1 si algo falla.
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const PUERTO = process.env.PUERTO || '8766';
const DIR = process.env.CAPTURAS || '/tmp/claude-0/s/484424711690/scratchpad';
const MOCK = fs.readFileSync(__dirname + '/mock6.js', 'utf8');
const fallos = [];
const check = (ok, msg) => { if (!ok) fallos.push(msg); console.log((ok ? 'OK    ' : 'FALLA ') + msg); return ok; };

async function abrir(b, dispositivo, query, { recordar = null } = {}) {
  const ctx = await b.newContext({ ...devices[dispositivo], deviceScaleFactor: 1 });
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto('http://localhost:' + PUERTO + '/?' + query); await p.waitForTimeout(1300);
  if (recordar) await p.evaluate(v => localStorage.setItem('nos.cyTab', v), recordar);
  await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(700);
  return { ctx, p, errs };
}
const tabSel = p => p.evaluate(() => [...document.querySelectorAll('#cyTabs [role=tab]')].map(t => t.getAttribute('aria-selected')).join(','));
const panelVisible = p => p.evaluate(() => [...document.querySelectorAll('.cyPanel')].filter(x => !x.hidden).map(x => x.id).join(','));

(async () => {
  const b = await chromium.launch(); fs.mkdirSync(DIR, { recursive: true });
  for (const dispositivo of ['iPhone SE', 'Pixel 7']) {
    const tag = dispositivo.replace(/\s+/g, '-').toLowerCase();
    console.log('--- ' + dispositivo);
    // 1) Ciclo propio (ella) con el selector: roles ARIA, paneles y ausencia de errores
    let { ctx, p, errs } = await abrir(b, dispositivo, 'm=home&k=1&cy=me&d=10&e=1', { recordar: 'ciclo' });
    const roles = await p.evaluate(() => {
      const tabs = [...document.querySelectorAll('#cyTabs [role=tab]')];
      return tabs.map(t => [t.textContent.trim(), t.getAttribute('aria-controls'), t.getAttribute('aria-selected'), t.tabIndex, document.getElementById(t.getAttribute('aria-controls'))?.getAttribute('role')]);
    });
    check(roles.length === 3 && roles.map(r => r[0]).join('|') === 'Ciclo|Intimidad|Más', dispositivo + ': las 3 pestañas son Ciclo, Intimidad y Más');
    check(roles.every(r => r[1] && r[4] === 'tabpanel'), dispositivo + ': cada pestaña controla un tabpanel (aria-controls)');
    check(roles[0][2] === 'true' && roles[1][2] === 'false', dispositivo + ': aria-selected inicial correcto');
    check(roles[0][3] === 0 && roles[1][3] === -1 && roles[2][3] === -1, dispositivo + ': roving tabindex (solo la activa es 0)');
    check((await p.locator('#cyTabs').getAttribute('role')) === 'tablist', dispositivo + ': el contenedor es role=tablist');

    // 2) Flechas: derecha, derecha (Más), izquierda (Intimidad)
    await p.locator('#cyT-ciclo').focus();
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
    check((await panelVisible(p)) === 'cyP-intim', dispositivo + ': flecha derecha pasa a Intimidad');
    check(await p.evaluate(() => document.activeElement?.id === 'cyT-intim'), dispositivo + ': la flecha mueve el foco a la pestaña nueva');
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100);
    check((await panelVisible(p)) === 'cyP-mas', dispositivo + ': flecha derecha pasa a Más');
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100);
    check((await panelVisible(p)) === 'cyP-ciclo', dispositivo + ': flecha derecha al final vuelve a Ciclo (círculo)');
    await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(100);
    check((await panelVisible(p)) === 'cyP-mas', dispositivo + ': flecha izquierda desde Ciclo va a Más');
    await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(100);

    // 3) Recordar la parte elegida
    await p.locator('#cyT-intim').tap(); await p.waitForTimeout(300);
    check((await tabSel(p)) === 'false,true,false', dispositivo + ': al tocar Intimidad queda seleccionada');
    const guardado = await p.evaluate(() => localStorage.getItem('nos.cyTab'));
    check(guardado === 'intim', dispositivo + ': localStorage nos.cyTab = intim (es ' + guardado + ')');
    await p.reload(); await p.waitForTimeout(1300);
    await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(700);
    check((await tabSel(p)) === 'false,true,false' && (await panelVisible(p)) === 'cyP-intim', dispositivo + ': tras recargar se restaura Intimidad');
    const indicador = await p.evaluate(() => getComputedStyle(document.querySelector('#cyTabs .cyInd')).transform);
    check(indicador !== 'none', dispositivo + ': el indicador tiene transform');
    await p.locator('#cyTabs').screenshot({ path: DIR + '/cytabs-' + tag + '-tabs.png' });

    // 4) Intimidad: Más tiene la sección de temperatura en la dueña
    await p.locator('#cyT-mas').tap(); await p.waitForTimeout(400);
    const mas = await p.evaluate(() => document.querySelector('#cycleMore')?.textContent || '');
    check(mas.includes('Para ti hoy') && mas.includes('¿Por qué me siento así?'), dispositivo + ': Más (ella) tiene "Para ti hoy" y "¿Por qué me siento así?"');
    check(!/Más de mi ciclo/.test(mas), dispositivo + ': Más ya no envuelve todo en "Más de mi ciclo"');
    await p.locator('#cyP-mas').screenshot({ path: DIR + '/cytabs-' + tag + '-mas-ella.png' });
    if (!check(errs.length === 0, dispositivo + ': sin errores de consola (ella, e=1) ' + JSON.stringify(errs))) { }
    await ctx.close();

    // 5) Relación hoy / Pastilla desde la tarjeta de hoy (pareja, cy=her)
    ({ ctx, p, errs } = await abrir(b, dispositivo, 'm=home&k=1&cy=her', { recordar: 'ciclo' }));
    const quick = await p.locator('#cyP-ciclo .ck-q').allTextContents();
    check(quick.includes('Relación hoy') && quick.includes('Pastilla'), dispositivo + ': la tarjeta de hoy trae "Relación hoy" y "Pastilla"');
    await p.locator('#cyP-ciclo .ck-q', { hasText: 'Relación hoy' }).tap(); await p.waitForTimeout(500);
    check((await panelVisible(p)) === 'cyP-intim', dispositivo + ': "Relación hoy" cambia a Intimidad');
    const formR = await p.evaluate(() => {
      const f = document.querySelector('#intimBody form[aria-label="Anotar relación"]');
      const dia = f?.querySelector('[data-fk="rel-day"]');
      return { existe: !!f, dia: dia?.value || null, foco: document.activeElement?.dataset?.fk || null };
    });
    const hoyStr = await p.evaluate(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Monterrey' }).format(new Date()));
    check(formR.existe, dispositivo + ': "Relación hoy" abre el formulario de relación');
    check(formR.dia === hoyStr, dispositivo + ': el formulario trae la fecha de hoy (' + formR.dia + ' vs ' + hoyStr + ')');
    check(formR.foco === 'rel-day', dispositivo + ': el foco cae en el primer campo (es ' + formR.foco + ')');
    // Pastilla
    await p.locator('#cyT-ciclo').tap(); await p.waitForTimeout(300);
    await p.locator('#cyP-ciclo .ck-q', { hasText: 'Pastilla' }).tap(); await p.waitForTimeout(500);
    const formE = await p.evaluate(() => ({ ec: !!document.querySelector('#intimBody [data-fk="ec-at"]'), foco: document.activeElement?.dataset?.fk || null, parte: [...document.querySelectorAll('.cyPanel')].filter(x => !x.hidden).map(x => x.id).join() }));
    check(formE.ec && formE.parte === 'cyP-intim', dispositivo + ': "Pastilla" abre el formulario de pastilla en Intimidad');
    check(formE.foco === 'ec-at', dispositivo + ': el foco cae en el primer campo de la pastilla (es ' + formE.foco + ')');
    await p.locator('#cyP-intim').screenshot({ path: DIR + '/cytabs-' + tag + '-intim-pastilla.png' }).catch(() => {});
    check(errs.length === 0, dispositivo + ': sin errores de consola (pareja) ' + JSON.stringify(errs));
    await p.locator('#cyT-ciclo').tap(); await p.waitForTimeout(400);
    await p.locator('#cyTabs').screenshot({ path: DIR + '/cytabs-' + tag + '-pareja-ciclo-tabs.png' });
    await p.locator('#cyP-ciclo').screenshot({ path: DIR + '/cytabs-' + tag + '-pareja-ciclo.png' });
    await p.locator('#cyT-mas').tap(); await p.waitForTimeout(400);
    const masP = await p.evaluate(() => document.querySelector('#cycleMore')?.textContent || '');
    check(masP.includes('Cómo acompañarla hoy'), dispositivo + ': Más (pareja) muestra "Cómo acompañarla hoy"');
    check(!/temperatura|Temperatura|LH|moco/i.test(masP), dispositivo + ': Más (pareja) no muestra temperatura, LH ni moco');
    await p.locator('#cyP-mas').screenshot({ path: DIR + '/cytabs-' + tag + '-mas-pareja.png' });

    // 6) Desbordes y objetivos táctiles en cada parte
    for (const t of ['ciclo', 'intim', 'mas']) {
      await p.locator('#cyT-' + t).tap(); await p.waitForTimeout(300);
      const m = await p.evaluate(() => {
        const sobra = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const chicos = [...document.querySelectorAll('.cyPanel:not([hidden]) button, #cyTabs [role=tab], .cyPanel:not([hidden]) a')]
          .filter(x => x.offsetParent && getComputedStyle(x).visibility !== 'hidden')
          .map(x => ({ t: (x.textContent || x.getAttribute('aria-label') || '').trim().slice(0, 30), h: Math.round(x.getBoundingClientRect().height), w: Math.round(x.getBoundingClientRect().width) }))
          .filter(x => x.h < 44 || x.w < 44);
        return { sobra, chicos };
      });
      check(m.sobra <= 0, dispositivo + ': sin desborde horizontal en ' + t + ' (sobra ' + m.sobra + ')');
      check(m.chicos.length === 0, dispositivo + ': todo mide 44 px o más en ' + t + ' → ' + JSON.stringify(m.chicos.slice(0, 8)));
    }
    await ctx.close();

    // 7) Sin tablas de intimidad (e=1): el selector funciona y no hay errores
    ({ ctx, p, errs } = await abrir(b, dispositivo, 'm=home&cy=her&e=1', { recordar: 'ciclo' }));
    check((await p.locator('#cyP-ciclo .ck-q').count()) === 0, dispositivo + ': sin tablas de intimidad no hay botones rápidos');
    await p.locator('#cyT-intim').tap(); await p.waitForTimeout(300);
    check((await panelVisible(p)) === 'cyP-intim', dispositivo + ': con e=1 el selector sigue funcionando');
    check(errs.length === 0, dispositivo + ': con e=1 no hay errores de consola ' + JSON.stringify(errs));
    await ctx.close();
  }
  await b.close();
  if (fallos.length) { console.log('\nFALLOS (' + fallos.length + '):\n- ' + fallos.join('\n- ')); console.log('FALLA'); process.exit(1); }
  console.log('TODO OK');
})().catch(e => { console.error(e); process.exit(1); });
