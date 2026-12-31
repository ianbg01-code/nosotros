// Prueba de la sección Intimidad (pestaña Ciclo): marcas, ventana abierta, escrituras y tabla faltante.
// Requiere el servidor en PUERTO (8766). Capturas en pruebas/shots-intim/.
const { chromium, devices } = require('playwright'); const fs = require('fs');
const PUERTO = process.env.PUERTO || '8766';
const DIR = __dirname + '/shots-intim';
const MOCK = fs.readFileSync(__dirname + '/mock6.js', 'utf8');
const fallos = [];
const check = (ok, msg) => { if (!ok) fallos.push(msg); return ok; };

async function abrirCiclo(b, dispositivo, query, tag) {
  const ctx = await b.newContext({ ...devices[dispositivo], deviceScaleFactor: 1 });
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto('http://localhost:' + PUERTO + '/?' + query); await p.waitForTimeout(1300);
  await p.tap('#tabbar [data-view=cycle]'); await p.waitForTimeout(700);
  await p.tap('#cyT-intim'); await p.waitForTimeout(200); // las secciones de Intimidad van en su pestaña
  return { ctx, p, errs, tag };
}

(async () => {
  const b = await chromium.launch(); fs.mkdirSync(DIR, { recursive: true });
  const out = {};
  for (const dispositivo of ['Pixel 7', 'iPhone SE']) {
    const tag = dispositivo.replace(/\s+/g, '-').toLowerCase();
    const { ctx, p, errs } = await abrirCiclo(b, dispositivo, 'm=home&k=1', tag);
    const r = {};
    r.seccion = await p.locator('#intimBody h2').first().textContent().catch(() => null);
    check(r.seccion === 'Intimidad', dispositivo + ': falta la sección Intimidad');
    r.ventana = await p.locator('#intimBody .im-win').count();
    check(r.ventana >= 1, dispositivo + ': no aparece la tarjeta de ventana abierta');
    // Marcas: el mes de la vista puede no tener los días; si no aparecen, se mira el mes anterior.
    const cuentaMarcas = () => p.evaluate(() => ({ rel: document.querySelectorAll('#v-cycle .ck-d.rel').length, ec: document.querySelectorAll('#v-cycle .ck-d.ec').length }));
    let marcas = await cuentaMarcas();
    if (!marcas.rel || !marcas.ec) { await p.locator('#v-cycle .ck-nav', { hasText: '‹' }).first().tap().catch(() => {}); await p.waitForTimeout(400); const m2 = await cuentaMarcas(); marcas = { rel: marcas.rel || m2.rel, ec: marcas.ec || m2.ec }; }
    r.marcas = marcas;
    check(marcas.rel >= 1, dispositivo + ': sin corazón en el calendario');
    check(marcas.ec >= 1, dispositivo + ': sin marca de pastilla en el calendario');
    await p.locator('#intimBody').scrollIntoViewIfNeeded(); await p.waitForTimeout(700); // las tarjetas entran al bajar (movimiento.js)
    await p.screenshot({ path: DIR + '/' + tag + '-intim.png' });
    await p.locator('#intimBody .im-win').first().screenshot({ path: DIR + '/' + tag + '-ventana.png' });

    // Preselección: el mock (k=1) tiene un DIU de cobre de ella visible; sin elegir nada, el chip DIU sale marcado y se guarda 'diu'.
    await p.evaluate(() => window.__writes.length = 0);
    await p.locator('#intimBody .im-btn', { hasText: 'Anotar relación' }).tap(); await p.waitForTimeout(400);
    const preMarcado = await p.locator('#intimBody [data-fk="prot-diu"]').getAttribute('aria-pressed');
    check(preMarcado === 'true', dispositivo + ': con DIU de ella visible, el chip DIU debe venir marcado (es ' + preMarcado + ')');
    await p.locator('#intimBody form[aria-label="Anotar relación"] button[type=submit]').tap(); await p.waitForTimeout(500);
    const wPre = await p.evaluate(() => window.__writes.filter(w => w[0] === 'insert' && w[1] === 'intimacy').map(w => w[2].protection));
    check(wPre[0] === 'diu', dispositivo + ': la preselección debía guardar diu, guardó ' + JSON.stringify(wPre));

    // Anotar una relación
    await p.evaluate(() => window.__writes.length = 0);
    await p.locator('#intimBody .im-btn', { hasText: 'Anotar relación' }).tap(); await p.waitForTimeout(400);
    await p.screenshot({ path: DIR + '/' + tag + '-form-relacion.png' });
    await p.locator('#intimBody form[aria-label="Anotar relación"] .im-chip', { hasText: 'Condón' }).tap();
    await p.locator('#intimBody form[aria-label="Anotar relación"] button[type=submit]').tap(); await p.waitForTimeout(500);
    const w1 = await p.evaluate(() => window.__writes.map(w => [w[0], w[1]]));
    r.escrituraRelacion = w1.some(w => w[0] === 'insert' && w[1] === 'intimacy');
    check(r.escrituraRelacion, dispositivo + ': anotar relación no escribió en intimacy');

    // Anotar una pastilla
    await p.evaluate(() => window.__writes.length = 0);
    await p.locator('#intimBody .im-btn', { hasText: 'Anoté una pastilla' }).tap(); await p.waitForTimeout(400);
    await p.screenshot({ path: DIR + '/' + tag + '-form-pastilla.png' });
    await p.locator('#intimBody form[aria-label="Anotar una pastilla"]').screenshot({ path: DIR + '/' + tag + '-form-pastilla-completo.png' });
    const quien = () => p.locator('#intimBody [data-fk^="by-"][aria-pressed=true]').textContent();
    r.quien = await quien(); check(r.quien === 'Yo', dispositivo + ': sin ciclos, "quién la tomó" debe ser Yo');
    await p.locator('#intimBody form[aria-label="Anotar una pastilla"] button[type=submit]').tap(); await p.waitForTimeout(500);
    const w2 = await p.evaluate(() => window.__writes.map(w => [w[0], w[1]]));
    r.escrituraPastilla = w2.some(w => w[0] === 'insert' && w[1] === 'ec_doses');
    check(r.escrituraPastilla, dispositivo + ': anotar pastilla no escribió en ec_doses');

    await p.locator('#intimBody summary', { hasText: 'Resumen y registros' }).tap(); await p.waitForTimeout(600);
    await p.locator('#intimBody .im-hist').scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    await p.locator('#intimBody .im-hist').screenshot({ path: DIR + '/' + tag + '-historial.png' });
    let dialogo = ''; p.once('dialog', d => { dialogo = d.message(); d.dismiss(); });
    await p.locator('#intimBody .im-danger').tap(); await p.waitForTimeout(300);
    check(/se quedan/.test(dialogo), dispositivo + ': el borrado debe avisar lo que se queda');
    r.chicos = await p.evaluate(() => [...document.querySelectorAll('#intimBody :is(button,summary,a,.im-in,.im-check)')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.textContent));
    check(!r.chicos.length, dispositivo + ': objetivos táctiles chicos ' + JSON.stringify(r.chicos));
    r.desbordeX = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    check(!r.desbordeX, dispositivo + ': desborde horizontal');
    r.errores = errs;
    check(errs.length === 0, dispositivo + ': errores de consola ' + JSON.stringify(errs));
    out[tag] = r; await ctx.close();

    // Quien tiene el ciclo es la pareja: ella sale por defecto. Si el ciclo es mío: Yo.
    for (const [cy, esperado] of [['her', 'Concha'], ['me', 'Yo']]) {
      const c = await abrirCiclo(b, dispositivo, 'm=home&k=1&cy=' + cy, tag + cy);
      await c.p.locator('#intimBody .im-btn', { hasText: 'Anoté una pastilla' }).tap(); await c.p.waitForTimeout(400);
      const q = await c.p.locator('#intimBody [data-fk^="by-"][aria-pressed=true]').textContent();
      check(q === esperado, dispositivo + ' cy=' + cy + ': quién la tomó = ' + q);
      await c.p.locator('#intimBody .im-btn', { hasText: 'Anoté una pastilla' }).tap(); await c.p.waitForTimeout(300);
      await c.p.evaluate(() => scrollTo(0, 0)); await c.p.waitForTimeout(300);
      await c.p.screenshot({ path: DIR + '/' + tag + '-cy-' + cy + '.png', fullPage: true });
      check(!c.errs.length, dispositivo + ' cy=' + cy + ': ' + c.errs);
      await c.ctx.close();
    }

    // Tabla faltante: aviso "aún se está preparando"
    const ctxE = await abrirCiclo(b, dispositivo, 'm=home&k=1&e=1', tag + '-e1');
    const txt = await ctxE.p.locator('#intimBody').textContent().catch(() => '');
    out[tag + ' e=1'] = { aviso: /aún se está preparando/.test(txt), errores: ctxE.errs };
    check(/aún se está preparando/.test(txt), dispositivo + ': con e=1 no sale el aviso de tabla faltante');
    await ctxE.ctx.close();
  }
  await b.close();
  console.log(JSON.stringify(out, null, 1));
  console.log(fallos.length ? 'FALLOS:\n- ' + fallos.join('\n- ') : 'TODO OK');
  process.exitCode = fallos.length ? 1 : 0;
})();
