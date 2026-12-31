// Verificación de Más: hubs, hojas de cuidado, guardar/borrar/deshacer, Ajustes, Respaldo y avisos con icono.
// Usa mock6 con memoria (lo que se guarda, se ve). Servidor en :8766 (o PORT=xxxx).
const { chromium, devices } = require('playwright'); const fs = require('fs');
const PORT = process.env.PORT || 8766, SHOTS = process.env.SHOTS;
const stateful = `
;(function(){ const base = window.supabase.createClient; let seq = 1000;
  window.supabase.createClient = (...a) => { const c = base(...a), from0 = c.from;
    c.from = table => { const T = window.__T, real = from0(table); if (!T[table]) T[table] = [];
      let op = 'select', payload, opts, one = false; const f = [];
      const hit = r => f.every(fn => fn(r));
      const run = () => { let rows = T[table];
        if (op === 'insert' || op === 'upsert') { const out = [].concat(payload).map(p => { const keys = op === 'upsert' && opts && opts.onConflict ? opts.onConflict.split(',') : op === 'upsert' ? ['user_id'] : null;
              const old = keys && rows.find(r => keys.every(k => r[k] === p[k]));
              if (old) return Object.assign(old, p);
              const n = Object.assign({ id: ++seq, created_at: new Date().toISOString() }, table === 'routine_checks' ? { user_id: 'u-a', day: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Monterrey' }).format(new Date()) } : {}, table === 'vouchers' ? { status: 'disponible' } : {}, table === 'expenses' ? { settled: false } : {}, p); rows.unshift(n); return n; });
            window.__writes.push([op, table, payload]); return { data: one ? out[0] : out, error: null }; }
        if (op === 'update') { const m = rows.filter(hit); m.forEach(r => Object.assign(r, payload)); window.__writes.push([op, table, payload]); return { data: m, error: null }; }
        if (op === 'delete') { T[table] = rows.filter(r => !hit(r)); window.__writes.push([op, table, {}]); return { data: null, error: null }; }
        return null; };
      const api = { select(c) { if (op === 'select') real.select(c); return api; },
        eq(k, v) { f.push(r => r[k] === undefined || r[k] === v); if (op === 'select') real.eq(k, v); return api; },
        in(k, v) { f.push(r => v.includes(r[k])); return api; }, not(k) { f.push(r => r[k] != null); return api; },
        is(k, v) { f.push(r => v === null ? r[k] == null : r[k] === v); if (op === 'select') real.is(k, v); return api; },
        gte() { return api; }, lt() { return api; }, lte() { return api; }, neq() { return api; }, order() { return api; }, limit() { return api; }, range(a, b) { return api; },
        insert(p) { op = 'insert'; payload = p; return api; }, upsert(p, o) { op = 'upsert'; payload = p; opts = o; return api; },
        update(p) { op = 'update'; payload = p; return api; }, delete() { op = 'delete'; return api; },
        single() { if (op === 'select') return real.single(); one = true; return Promise.resolve(run()); },
        maybeSingle() { return op === 'select' ? real.maybeSingle() : Promise.resolve(run()); },
        then(ok, ko) { return (op === 'select' ? Promise.resolve(real).then(x => x) : Promise.resolve(run())).then(ok, ko); } };
      return api; };
    return c; }; })();`;
const mock = fs.readFileSync(__dirname + '/mock6.js', 'utf8').replace('window.__writes=[];', 'window.__T=T; window.__writes=[];') + stateful;
let fails = 0; const errs = [];
const ok = (name, cond, extra) => { console.log((cond ? 'OK   ' : 'FALLA ') + name + (cond || extra === undefined ? '' : ' → ' + extra)); if (!cond) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const open = async (q, dev) => {
    const ctx = await b.newContext({ ...devices[dev || 'iPhone SE'], deviceScaleFactor: 1, acceptDownloads: true });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: mock }));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    p.accept = true; p.dialogs = []; p.on('dialog', d => { p.dialogs.push(d.message()); p.accept ? d.accept() : d.dismiss(); });
    await p.goto('http://localhost:' + PORT + '/?' + q); await p.waitForTimeout(1300);
    return p;
  };
  const wait = (p, ms = 500) => p.waitForTimeout(ms);
  const sheet = async (p, id) => { await p.evaluate(i => { document.querySelector('[data-open=' + i + ']').click(); }, id); await wait(p, 700); };
  const back = async p => { await p.goBack(); await wait(p, 700); };
  const unfold = async (p, id) => { await p.evaluate(i => document.querySelectorAll('#p-' + i + ' details').forEach(d => d.open = true), id); await wait(p, 200); };
  const text = async (p, s) => (await p.locator(s).count()) ? (await p.locator(s).first().innerText()).replace(/\s+/g, ' ') : '';
  const toast = p => p.evaluate(() => { const t = document.querySelector('#toast'); return { t: t.textContent, ic: (t.querySelector('use') || { getAttribute: () => null }).getAttribute('href'), on: t.classList.contains('show') }; });
  const toastIs = async (p, t, ic) => { const x = await toast(p); ok('aviso "' + t + '" con icono ' + ic, x.on && x.t === t && x.ic === '#' + ic && await p.evaluate(i => !!document.getElementById(i), ic), JSON.stringify(x)); };
  const has = async (p, sel, t, name) => ok(name, (await text(p, sel)).includes(t), t);
  const no = async (p, sel, t, name) => ok(name, !(await text(p, sel)).includes(t), t);
  const click = async (p, sel) => { await p.click(sel); await wait(p); };

  let p = await open('m=home&k=1');
  await p.click('#tabbar [data-view=more]'); await wait(p);
  for (const h of ['cuidar', 'juntos', 'fechas', 'juegos', 'casa']) {
    await p.click('[data-hub=' + h + ']'); await wait(p);
    ok('hub ' + h + ' abre', await p.isVisible('#hub-' + h));
    await back(p); ok('Atrás regresa de ' + h + ' a Más', await p.isVisible('.hubHome') && !(await p.isVisible('#hub-' + h)));
  }
  await p.click('[data-hub=juntos]'); await wait(p); await p.click('#hub-juntos [data-open=vales]'); await wait(p, 700);
  await back(p); ok('Atrás cierra la hoja y deja el hub', !(await p.isVisible('#overlay')) && await p.isVisible('#hub-juntos'));
  await click(p, '#hub-juntos [data-hubback]');

  // vales con Deshacer
  await sheet(p, 'vales');
  await p.fill('#p-vales form input', 'Vale de prueba'); await click(p, '#p-vales form button');
  await has(p, '#p-vales', 'Vale de prueba', 'vale regalado aparece'); await toastIs(p, 'Vale regalado', 'i-gift');
  ok('campo del vale queda vacío', await p.inputValue('#p-vales form input') === '');
  await p.click('#p-vales >> text=Canjear'); await wait(p, 300);
  ok('canjear muestra Deshacer', await p.isVisible('#undoBar.show button'));
  const lay = await p.evaluate(() => { const u = document.querySelector('#undoBar').getBoundingClientRect(), t = document.querySelector('#toast'), r = t.getBoundingClientRect(); return !t.classList.contains('show') || r.bottom <= u.top || r.top >= u.bottom; });
  ok('barra Deshacer y aviso no se enciman', lay);
  ok('botón Deshacer mide 44px', (await p.locator('#undoBar button').boundingBox()).height >= 44);
  await click(p, '#undoBar button'); ok('deshacer regresa Canjear', await p.isVisible('#p-vales >> text=Canjear'));
  await p.click('#p-vales >> text=Canjear'); await wait(p, 5700);
  await has(p, '#p-vales', 'Canjeado: falta cumplirlo', 'canje guardado a los 5 s');
  await click(p, '#p-vales [aria-label="Borrar vale: Vale de prueba"]'); await no(p, '#p-vales', 'Vale de prueba', 'vale borrado');
  await back(p);

  // paseos
  await sheet(p, 'paseos'); await unfold(p, 'paseos');
  await p.fill('#p-paseos input[aria-label=Lugar]', 'Museo'); await click(p, '#p-paseos [aria-label="4 estrellas"]'); await click(p, '#p-paseos form button[type=submit]');
  await has(p, '#p-paseos', 'Museo', 'paseo guardado'); await has(p, '#p-paseos', '3 paseos', 'contador de paseos sube'); await toastIs(p, 'Paseo guardado', 'i-flower');
  ok('estrellas se reinician', await p.locator('#p-paseos .star[aria-pressed=true]').count() === 0);
  await click(p, '#p-paseos [aria-label="Borrar paseo: Museo"]'); await no(p, '#p-paseos .list', 'Museo', 'paseo borrado'); await back(p);

  // consuelo
  await sheet(p, 'consuelo');
  await p.fill('#p-consuelo form input', 'Pan dulce'); await p.press('#p-consuelo form input', 'Enter'); await wait(p); await has(p, '#p-consuelo', 'Pan dulce', 'consuelo guardado'); await toastIs(p, 'Guardado en tu caja', 'i-heart');
  await click(p, '#p-consuelo >> text=Lo necesito'); ok('"Lo necesito" muestra algo', (await text(p, '#p-consuelo p.q')).length > 3);
  await click(p, '#p-consuelo [aria-label="Quitar de la caja: Pan dulce"]'); await no(p, '#p-consuelo', 'Pan dulce', 'consuelo borrado'); await back(p);

  // recetas
  await sheet(p, 'recetas'); await unfold(p, 'recetas');
  await p.fill('#p-recetas input', 'Pozole'); await p.fill('#p-recetas textarea', 'Maíz y chile'); await click(p, '#p-recetas form button');
  await has(p, '#p-recetas', 'Pozole', 'receta guardada'); await toastIs(p, 'Receta guardada', 'i-pot');
  const rec = '#p-recetas li:has-text("Pozole")';
  await click(p, rec + ' .cookBtn'); await has(p, rec, 'Cocinada 1 vez', 'receta cocinada'); await toastIs(p, '¡Qué rico!', 'i-pot');
  await click(p, rec + ' .undoLink'); await has(p, rec, 'Todavía no la cocinan', 'cocinada deshecha');
  await click(p, rec + ' [aria-label^="Borrar receta"]'); await no(p, '#p-recetas .list', 'Pozole', 'receta borrada'); await back(p);

  // canción
  await sheet(p, 'cancion'); await unfold(p, 'cancion');
  await p.fill('#p-cancion input[aria-label=Canción]', 'Cielito lindo'); await click(p, '#p-cancion form button');
  await has(p, '#p-cancion', 'Cielito lindo', 'canción guardada'); await toastIs(p, 'Canción guardada', 'i-music');
  await p.fill('#p-cancion input[type=url]', 'http://x.com'); await click(p, '#p-cancion form button'); ok('enlace sin https se rechaza', (await toast(p)).t.includes('https://'));
  await click(p, '#p-cancion [aria-label^="Quitar mi canción"]'); await no(p, '#p-cancion .song-card', 'Cielito', 'canción quitada'); await back(p);

  // lugares
  await sheet(p, 'lugares'); await unfold(p, 'lugares');
  await p.fill('#p-lugares input[aria-label="Nombre del lugar"]', 'Nevería Roma'); await click(p, '#p-lugares form button[type=submit]');
  await has(p, '#p-lugares', 'Nevería Roma', 'lugar agregado'); await toastIs(p, 'Lugar agregado', 'i-pin');
  await p.fill('#p-lugares input[aria-label="Nombre del lugar"]', 'nevería roma'); await click(p, '#p-lugares form button[type=submit]'); ok('lugar repetido avisa', (await toast(p)).t.includes('ya está'));
  const lug = '#p-lugares li:has-text("Nevería Roma")';
  await click(p, lug + ' .lugaresCita'); await has(p, lug, 'Ya en la ruleta', 'pasa a la ruleta'); await toastIs(p, 'Listo, ya está en la ruleta', 'i-sparkle');
  await click(p, lug + ' >> text=Ya fuimos'); await has(p, lug, 'Volver a pendiente', 'marcado como visitado');
  const col = await p.locator(lug + ' > div').first().boundingBox();
  ok('visitado: el texto no queda en una columna angosta (SE)', col.width >= 180, col.width);
  await click(p, lug + ' >> text=Volver a pendiente'); await has(p, lug, 'Ya fuimos', 'regresa a pendiente');
  await click(p, '#p-lugares >> text=Sorpréndenos'); ok('sorpresa elige un lugar', (await text(p, '#p-lugares p.q')).includes('·'));
  await click(p, lug + ' [aria-label^="Quitar"]'); await no(p, '#p-lugares', 'Nevería Roma', 'lugar borrado'); await back(p);

  // rutina
  await sheet(p, 'rutina'); await unfold(p, 'rutina');
  await p.fill('#p-rutina input', 'Meditar'); await click(p, '#p-rutina form button'); await has(p, '#p-rutina', 'Meditar', 'paso agregado');
  await click(p, '#p-rutina [aria-label="Marcar: Meditar"]'); ok('paso marcado', await p.isVisible('#p-rutina [aria-label="Desmarcar: Meditar"]'));
  await click(p, '#p-rutina [aria-label="Desmarcar: Meditar"]'); ok('paso desmarcado', await p.isVisible('#p-rutina [aria-label="Marcar: Meditar"]'));
  await click(p, '#p-rutina li:has-text("Meditar") [aria-label="Quitar paso"]'); await no(p, '#p-rutina', 'Meditar', 'paso borrado'); await back(p);

  // tradiciones
  await sheet(p, 'tradiciones'); await unfold(p, 'tradiciones');
  await p.fill('#p-tradiciones input[aria-label="Nombre de la tradición"]', 'Posada'); await p.selectOption('#p-tradiciones select', '2'); await p.fill('#p-tradiciones input[type=number]', '31'); await click(p, '#p-tradiciones form button');
  ok('día que no existe avisa', (await toast(p)).t.includes('no existe'));
  await p.fill('#p-tradiciones input[type=number]', '15'); await click(p, '#p-tradiciones form button'); await has(p, '#p-tradiciones', 'Posada', 'tradición agregada'); await toastIs(p, 'Tradición agregada', 'i-cal');
  const tr = '#p-tradiciones li:has-text("Posada")';
  await click(p, tr + ' >> text=La hicimos este año'); await has(p, tr, 'Hecha este año', 'tradición marcada'); await toastIs(p, '¡Qué bonito!', 'i-heart');
  const bx = await p.locator(tr + ' [aria-label^="Borrar tradición"]').boundingBox(), hb = await p.locator(tr + ' .hecha').boundingBox();
  ok('tradición hecha: borrar va en la misma fila (SE)', Math.abs((bx.y + bx.height / 2) - (hb.y + hb.height / 2)) < 20, bx.y + ' / ' + hb.y);
  await click(p, tr + ' .undoLink'); await has(p, tr, 'La hicimos este año', 'marca deshecha');
  await click(p, tr + ' [aria-label^="Borrar tradición"]'); await no(p, '#p-tradiciones .list', 'Posada', 'tradición borrada'); await back(p);

  // frasco
  await sheet(p, 'frasco');
  await p.fill('#p-frasco input', 'Gracias por hoy'); await click(p, '#p-frasco form button'); await toastIs(p, 'Al frasco', 'i-jar');
  await has(p, '#p-frasco form', 'Actualizar la de hoy', 'botón pasa a Actualizar');
  await click(p, '#p-frasco >> text=Sacar un papelito'); ok('sale un papelito', (await text(p, '#p-frasco p.q')).includes('“'));
  await click(p, '#p-frasco >> text=Quitar la de hoy'); await has(p, '#p-frasco form', 'Guardar de hoy', 'gratitud quitada'); await back(p);

  // check-in y manual
  await sheet(p, 'checkin'); await unfold(p, 'checkin');
  for (let i = 0; i < 3; i++) await p.fill('#p-checkin textarea >> nth=' + i, '');
  await click(p, '#p-checkin form button'); ok('check-in vacío pide las 3', (await toast(p)).t.includes('3 preguntas'));
  for (const [i, t] of [[0, 'Bien'], [1, 'Abrazos'], [2, 'Todo']]) await p.fill('#p-checkin textarea >> nth=' + i, t);
  await click(p, '#p-checkin form button'); await has(p, '#p-checkin form', 'Actualizar mi check-in', 'check-in guardado'); await has(p, '#p-checkin', 'Concha aún no contesta', 'aparece lo de la pareja'); await back(p);
  await sheet(p, 'manual'); await unfold(p, 'manual');
  await p.fill('#p-manual input >> nth=0', 'Té caliente'); await click(p, '#p-manual form button'); await toastIs(p, 'Guardado', 'i-check'); await back(p);
  await sheet(p, 'manual'); await unfold(p, 'manual'); ok('manual conserva lo guardado', await p.inputValue('#p-manual input >> nth=0') === 'Té caliente'); await back(p);

  // juegos
  await sheet(p, 'reto'); await click(p, '#p-reto >> text=¡Lo hicimos!'); await toastIs(p, '¡Reto cumplido!', 'i-sparkle'); await has(p, '#p-reto', 'Cumplido el', 'reto marcado');
  await click(p, '#p-reto .undoLink'); ok('reto deshecho', await p.isVisible('#p-reto >> text=¡Lo hicimos!')); await back(p);
  await sheet(p, 'esto'); const n0 = await text(p, '#p-esto .estoN'); await p.click('#p-esto .estoOpt >> nth=0'); await wait(p, 900); ok('esto o aquello avanza', await text(p, '#p-esto .estoN') !== n0); await back(p);
  await sheet(p, 'esto'); for (let k = 0; k < 4; k++) { if (await p.isVisible('#p-esto .estoOpt')) { await p.click('#p-esto .estoOpt >> nth=0'); await wait(p, 900); } }
  await has(p, '#p-esto', 'Listo por esta semana', 'esto o aquello: 4 pares por semana'); await back(p);
  await sheet(p, 'quiz'); await has(p, '#p-quiz', 'Sugerida', 'quiz: pregunta sugerida');
  const q0 = await text(p, '#p-quiz .quizSug .q'); await click(p, '#p-quiz .quizSug >> text=Otra'); ok('quiz: otra sugerida', await text(p, '#p-quiz .quizSug .q') !== q0);
  const q1 = await text(p, '#p-quiz .quizSug .q'); await p.fill('#p-quiz .quizSug input', 'Tacos'); await click(p, '#p-quiz .quizSug button[type=submit]');
  await has(p, '#p-quiz', q1, 'quiz: sugerida guardada en Mis preguntas'); ok('quiz: la siguiente es otra', await text(p, '#p-quiz .quizSug .q') !== q1);
  await unfold(p, 'quiz');
  await p.fill('#p-quiz input[aria-label^="Una pregunta"]', '¿Mi fruta?'); await p.fill('#p-quiz input[aria-label^="La respuesta"]', 'Mango'); await click(p, '#p-quiz .quizAdd button[type=submit]');
  await has(p, '#p-quiz', '¿Mi fruta?', 'pregunta agregada'); await has(p, '#p-quiz', 'Mango', 'con su respuesta');
  await p.fill('#p-quiz input[aria-label="Tu respuesta"]', 'Jazz'); await click(p, '#p-quiz button:has-text("Adivinar")'); await has(p, '#p-quiz', 'Tú dijiste: Jazz', 'adivinanza guardada');
  await click(p, '#p-quiz .quizMark button >> nth=0'); await has(p, '#p-quiz', '¡Acertaste!', 'marcar acierto');
  await click(p, '#p-quiz [aria-label="Quitar pregunta: ¿Mi fruta?"]'); await no(p, '#p-quiz', '¿Mi fruta?', 'pregunta borrada'); await back(p);
  await sheet(p, 'capsula'); await p.fill('#p-capsula textarea', 'Hola futuro'); await click(p, '#p-capsula >> text=Guardar cápsula'); await toastIs(p, 'Cápsula guardada', 'i-hourglass'); ok('cápsula limpia el texto', await p.inputValue('#p-capsula textarea') === ''); await back(p);

  // ahorro
  await sheet(p, 'ahorro'); await unfold(p, 'ahorro');
  await p.fill('#p-ahorro input[aria-label="Nombre de la meta"]', 'Bici'); await p.fill('#p-ahorro input[aria-label^="Cuánto"]', '1,500'); await click(p, '#p-ahorro >> text=Crear meta'); await has(p, '#p-ahorro', 'Bici', 'meta creada');
  const meta = '#p-ahorro .box:has-text("Bici")';
  await p.fill(meta + ' input', '500'); await click(p, meta + ' >> text=Aportar'); await has(p, meta, '33%', 'aporte actualiza avance');
  await click(p, meta + ' [aria-label^="Quitar meta"]'); await no(p, '#p-ahorro', 'Bici', 'meta borrada'); await back(p);

  // voz
  await sheet(p, 'voz'); await click(p, '#p-voz .recBtn'); await wait(p, 900); ok('grabando muestra Detener', (await text(p, '#p-voz .recBtn')).includes('Detener'));
  await click(p, '#p-voz .recBtn'); await click(p, '#p-voz >> text=Enviar'); await toastIs(p, 'Enviado', 'i-mic'); ok('regresa a Grabar', await p.isVisible('#p-voz .recBtn'));
  await back(p);

  // cuentas
  await sheet(p, 'money'); await unfold(p, 'money');
  const cut = await p.evaluate(() => [...document.querySelectorAll('#p-money .seg button')].filter(x => x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().right > x.parentElement.getBoundingClientRect().right).map(x => x.textContent));
  ok('cuentas: las opciones caben en SE', !cut.length, cut);
  await p.fill('#mTitle', 'Helado'); await p.fill('#mAmount', '100'); await click(p, '#moneyForm button[type=submit]'); await has(p, '#moneyList', 'Helado', 'gasto agregado'); await has(p, '#balance', '240', 'saldo actualizado');
  await click(p, '#moneyList [aria-label="Borrar Helado"]'); await no(p, '#moneyList', 'Helado', 'gasto borrado');
  await click(p, '#settleBtn'); await toastIs(p, '¡A mano!', 'i-check'); await has(p, '#balance', 'Están a mano', 'saldo en cero'); await back(p);

  // nos vemos y cuando nos veamos
  await sheet(p, 'meet'); await unfold(p, 'events'); await p.fill('#meetNoteIn', 'Nota a medias'); await wait(p, 900);
  ok('nos vemos: no se pisa lo que escribes al terminar de abrir', await p.inputValue('#meetNoteIn') === 'Nota a medias' && await p.evaluate(() => document.querySelector('#meetEdit').open));
  await p.fill('#meetAt', '2027-03-01T18:00'); await click(p, '#meetForm button'); await toastIs(p, 'Cuenta regresiva lista', 'i-heart'); await wait(p, 300); ok('nos vemos cierra la hoja', !(await p.isVisible('#overlay')));
  await sheet(p, 'meet');
  await p.fill('#evMeet form.row input', 'Ir al cine'); await click(p, '#evMeet form.row button'); await has(p, '#evMeet', 'Ir al cine', 'pendiente de visita agregado');
  await click(p, '#evMeet [aria-label="Marcar: Ir al cine"]'); ok('pendiente marcado', await p.isVisible('#evMeet [aria-label="Hecho: Ir al cine"]'));
  await click(p, '#evMeet [aria-label="Quitar Ir al cine"]'); await no(p, '#evMeet', 'Ir al cine', 'pendiente borrado');
  await click(p, '#meetClear'); await wait(p, 300); ok('quitar fecha cierra', !(await p.isVisible('#overlay'))); await toastIs0(p);

  // lista compartida y fechas
  await p.click('#tabbar [data-view=more]'); await wait(p); await click(p, '[data-hub=casa]'); await click(p, '#hub-casa [data-plan=shop]');
  await p.fill('#shopText', 'Huevo'); await click(p, '#shopForm button'); await has(p, '#shopList', 'Huevo', 'artículo agregado');
  ok('lista: el foco sigue en el campo', await p.evaluate(() => document.activeElement.id === 'shopText'));
  await p.fill('#shopText', 'Pan'); await p.press('#shopText', 'Enter'); await wait(p); await has(p, '#shopList', 'Pan', 'lista: con Enter el artículo aparece sin salir del campo');
  await click(p, '#shopList [aria-label="Borrar Huevo"]'); await no(p, '#shopList', 'Huevo', 'artículo oculto'); await click(p, '#undoBar button'); await has(p, '#shopList', 'Huevo', 'artículo regresa');
  await p.click('#tabbar [data-view=more]'); await wait(p); if (await p.isVisible('#hub-casa')) await click(p, '#hub-casa [data-hubback]');
  await sheet(p, 'likes'); await p.fill('#likeIn', 'Tu risa nueva'); await click(p, '#likeForm button'); await has(p, '#likesFromMe', 'Tu risa nueva', 'me gusta agregado'); await back(p);
  await sheet(p, 'phrases'); await p.fill('#phraseText', 'Chaparrita'); await click(p, '#phraseForm button'); await has(p, '#phraseList', 'Chaparrita', 'frase agregada'); await back(p);

  // Ajustes y Respaldo
  await sheet(p, 'settings');
  await p.fill('#myName', 'Ian B'); await click(p, '#setForm button'); ok('ajustes guardan el nombre', (await p.evaluate(() => window.__writes.some(w => w[1] === 'members' && w[2].name === 'Ian B'))));
  await click(p, '#lockReset'); ok('crear PIN abre la hoja del PIN', await p.isVisible('#p-pin')); await back(p); if (await p.isVisible('#overlay')) await back(p);
  await sheet(p, 'settings'); p.accept = false; await click(p, '#logout'); p.accept = true; ok('cerrar sesión pide confirmación', /Cerrar sesión/.test(p.dialogs[p.dialogs.length - 1])); await back(p);
  await sheet(p, 'settings'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#backupBtn')]); const data = fs.readFileSync(await dl.path(), 'utf8');
  ok('respaldo descarga sin lo privado', data.includes('Sopa de tortilla') && !data.includes('Cuenta conmigo') && !data.includes('Esta noche') && !data.includes('cycle'));
  await wait(p, 200); await toastIs0(p); await back(p);
  await p.context().close();

  // pareja sin conectar: código y compartir
  p = await open('m=home&p=1');
  await p.evaluate(() => { window.__copied = ''; navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copied = t; } }, configurable: true }); });
  await sheet(p, 'settings'); ok('código visible en Ajustes', (await text(p, '#code')).replace(/\W/g, '') === '15B3C41D');
  await click(p, '#codeShare'); ok('compartir copia el código', await p.evaluate(() => window.__copied === '15B3C41D')); await toastIs(p, 'Código copiado', 'i-heart');
  await p.context().close();

  ok('sin errores de consola ni de página', !errs.length, errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FALLAS' : 'RESULTADO: todo OK'); process.exit(fails ? 1 : 0);
  async function toastIs0(pg) { const x = await toast(pg); ok('aviso visible: ' + x.t, x.on && !!x.t); }
})();
