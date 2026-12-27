// Prueba del Inicio nuevo: invitación (C1), aviso de notificaciones descartable (C2),
// accesos a un toque (C8), vales por canjear (D5) y aviso neutro de tabla faltante (C9).
// Requiere el servidor estático del repo. Puerto: PORT=8766 por defecto (ej. PORT=8781 node pruebas/inicio-ui.js).
// Capturas: SHOTS=<carpeta> (por defecto pruebas/shots-inicio/, que está fuera de git).
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const PORT = process.env.PORT || '8766';
const BASE = 'http://localhost:' + PORT + '/';
const OUT = process.env.SHOTS || path.join(__dirname, 'shots-inicio');
fs.mkdirSync(OUT, { recursive: true });
const fallos = []; const ok = (cond, msg) => { if (!cond) fallos.push(msg); };

async function nuevoContexto(b, dev) {
  const ctx = await b.newContext({ ...dev, deviceScaleFactor: 1 });
  // Headless Chromium informa permiso "denied"; la prueba simula el estado "todavía no preguntado".
  await ctx.addInitScript(() => { try { Object.defineProperty(Notification, 'permission', { get: () => 'default', configurable: true }); } catch { /* sin efecto */ } });
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'mock6.js'), 'utf8') }));
  return ctx;
}
function vigilar(p, errs) {
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
}
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }, sel);
const desborda = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth);

(async () => {
  const b = await chromium.launch();
  const devs = [[devices['iPhone 13'], 'iphone'], [devices['iPhone SE'], 'se'], [devices['Pixel 7'], 'android']];
  const errores = {};

  for (const [dev, nombre] of devs) {
    // 1) Pareja sola (p=1): invitación visible con el código en grande; sin aviso de notificaciones ni vales.
    {
      const ctx = await nuevoContexto(b, dev); const p = await ctx.newPage(); const errs = []; vigilar(p, errs);
      await p.goto(BASE + '?m=home&p=1'); await p.waitForTimeout(1200);
      ok(await visible(p, '#inviteHome'), nombre + ': invitación no visible con pareja sola');
      const codigo = await p.textContent('#inviteCode');
      ok(/15B3.*C41D/.test(codigo), nombre + ': código mal formado: ' + codigo);
      ok(await p.textContent('#inviteShare') !== '', nombre + ': botón de invitación vacío');
      ok(!(await visible(p, '#pushHome')), nombre + ': aviso de notificaciones visible con pareja sola');
      ok(!(await visible(p, '#valesHome')), nombre + ': vales visibles sin vales');
      ok(!(await desborda(p)), nombre + ': desborda en Inicio con pareja sola');
      await p.screenshot({ path: path.join(OUT, nombre + '-pareja-sola.png'), fullPage: true });
      // Compartir (en Chromium headless no hay hoja nativa: cae a copiar). No debe lanzar error.
      await p.tap('#inviteShare'); await p.waitForTimeout(400);
      const sinTapErr = errs.filter(x => /share|clipboard/i.test(x));
      ok(sinTapErr.length === 0, nombre + ': compartir produjo error de consola: ' + sinTapErr.join(' | '));
      // Accesos a un toque: cada uno abre su hoja.
      await p.tap('.accesos [data-plan=shop]'); await p.waitForTimeout(500);
      ok(await p.evaluate(() => !document.getElementById('v-plans').hidden && !document.getElementById('pane-shop').hidden), nombre + ': Lista no abrió Planes › Lista');
      await p.tap('#tabbar [data-view=home]'); await p.waitForTimeout(300);
      for (const [sel, panel] of [['[data-open=money]', 'p-money'], ['[data-open=vales]', 'p-vales']]) {
        const ac = await p.$('.accesos ' + sel); ok(!!ac, nombre + ': falta acceso ' + sel);
        if (!ac) continue;
        await p.tap('.accesos ' + sel); await p.waitForTimeout(500);
        const abre = await p.evaluate(id => { const e = document.getElementById(id); return !!e && e.classList.contains('on') && !document.getElementById('overlay').hidden; }, panel);
        ok(abre, nombre + ': el acceso ' + sel + ' no abrió ' + panel);
        await p.evaluate(() => document.getElementById('closeSheet').click()); await p.waitForTimeout(600);
      }
      await ctx.close(); errores[nombre + '-pareja-sola'] = errs;
    }

    // 2) Pareja completa, notificaciones sin suscripción: aviso visible; "Ahora no" lo oculta y se recuerda.
    {
      const ctx = await nuevoContexto(b, dev); const p = await ctx.newPage(); const errs = []; vigilar(p, errs);
      await p.goto(BASE + '?m=home'); await p.waitForTimeout(1300);
      ok(!(await visible(p, '#inviteHome')), nombre + ': invitación visible con pareja completa');
      const avisoVisible = await visible(p, '#pushHome');
      // En iPhone fuera de la app instalada no hay push: el aviso debe quedarse oculto (Ajustes lo explica).
      if (nombre === 'android') ok(avisoVisible, nombre + ': aviso de notificaciones no visible con pareja y sin suscripción');
      else ok(!avisoVisible, nombre + ': aviso de notificaciones visible en iPhone fuera de la app instalada');
      await p.screenshot({ path: path.join(OUT, nombre + '-pareja.png') });
      if (nombre === 'android') {
        await p.tap('#pushHomeLater'); await p.waitForTimeout(300);
        ok(!(await visible(p, '#pushHome')), nombre + ': "Ahora no" no ocultó el aviso');
        await p.reload(); await p.waitForTimeout(1300);
        ok(!(await visible(p, '#pushHome')), nombre + ': el aviso descartado volvió tras recargar');
      }
      ok(!(await desborda(p)), nombre + ': desborda en Inicio con pareja completa');
      await ctx.close(); errores[nombre + '-pareja'] = errs;
    }

    // 3) Vales por canjear (k=1 trae vales): la línea aparece con el número y abre la hoja de vales.
    {
      const ctx = await nuevoContexto(b, dev); const p = await ctx.newPage(); const errs = []; vigilar(p, errs);
      await p.goto(BASE + '?m=home&k=1'); await p.waitForTimeout(1300);
      ok(await visible(p, '#valesHome'), nombre + ': línea de vales no visible con vales disponibles');
      const etiqueta = await p.getAttribute('#valesHome', 'aria-label');
      ok(etiqueta === 'Tienes 1 vale por canjear', nombre + ': etiqueta de vales: ' + etiqueta);
      ok((await p.textContent('#valesN')) === '1', nombre + ': número de vales distinto de 1');
      ok(!(await desborda(p)), nombre + ': desborda con la línea de vales');
      await p.screenshot({ path: path.join(OUT, nombre + '-vales.png') });
      await p.tap('#valesHome'); await p.waitForTimeout(500);
      ok(await p.evaluate(() => document.getElementById('p-vales').classList.contains('on')), nombre + ': la línea de vales no abrió la hoja');
      await ctx.close(); errores[nombre + '-vales'] = errs;
    }

    // 4) Tabla faltante (e=1): nada de vales en Inicio y ningún nombre de archivo SQL en pantalla.
    {
      const ctx = await nuevoContexto(b, dev); const p = await ctx.newPage(); const errs = []; vigilar(p, errs);
      await p.goto(BASE + '?m=home&k=1&e=1'); await p.waitForTimeout(1300);
      ok(!(await visible(p, '#valesHome')), nombre + ': la línea de vales aparece con la tabla faltante');
      await p.tap('#tabbar [data-view=more]'); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelector('[data-open=vales]').click()); await p.waitForTimeout(600);
      const texto = await p.evaluate(() => document.body.innerText);
      ok(!/schema\d|\.sql/i.test(texto), nombre + ': se ve el nombre de un archivo SQL en pantalla');
      ok(texto.includes('Esta parte aún se está preparando'), nombre + ': aviso neutro no aparece con tabla faltante');
      await ctx.close(); errores[nombre + '-falta'] = errs;
    }
  }

  let totalErr = 0;
  for (const [k, v] of Object.entries(errores)) { if (v.length) { totalErr += v.length; console.log('errores ' + k + ':', v); } }
  if (totalErr) fallos.push('errores de consola/página: ' + totalErr);
  console.log(fallos.length ? 'FALLOS:\n- ' + fallos.join('\n- ') : 'OK: todas las comprobaciones pasaron');
  await b.close();
  process.exit(fallos.length ? 1 : 0);
})();
