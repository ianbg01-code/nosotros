// Juegos: "Esto o aquello" (4 pares por semana) y "¿Cuánto me conoces?" (sugeridas).
// Usa Playwright con Pixel 7 y el mock de Supabase (pruebas/mock6.js, k=1). Servidor en :8766 (arranca uno si no hay).
const { chromium, devices } = require('playwright'); const fs = require('fs'); const { spawn } = require('child_process');
const path = require('path'); const REPO = path.resolve(__dirname, '..');
const PORT = 8766, BASE = 'http://localhost:' + PORT;
const stateful = `
;(function(){ const base = window.supabase.createClient; let seq = 1000;
  window.supabase.createClient = (...a) => { const c = base(...a), from0 = c.from;
    c.from = table => { const T = window.__T, real = from0(table); if (!T[table]) T[table] = [];
      let op = 'select', payload, opts, one = false; const f = [];
      const hit = r => f.every(fn => fn(r));
      const run = () => { let rows = T[table];
        if (op === 'insert' || op === 'upsert') { const out = [].concat(payload).map(p => { const n = Object.assign({ id: ++seq, created_at: new Date().toISOString() }, table === 'choices' || table === 'quiz_q' || table === 'quiz_a' ? { user_id: 'u-a' } : {}, p); rows.unshift(n); return n; });
            window.__writes.push([op, table, payload]); return { data: one ? out[0] : out, error: null }; }
        if (op === 'delete') { T[table] = rows.filter(r => !hit(r)); return { data: null, error: null }; }
        return null; };
      const api = { select(c) { if (op === 'select') real.select(c); return api; },
        eq(k, v) { f.push(r => r[k] === undefined || r[k] === v); if (op === 'select') real.eq(k, v); return api; },
        in(k, v) { f.push(r => v.includes(r[k])); return api; }, not(k) { f.push(r => r[k] != null); return api; },
        is(k, v) { f.push(r => v === null ? r[k] == null : r[k] === v); if (op === 'select') real.is(k, v); return api; },
        gte() { return api; }, lt() { return api; }, lte() { return api; }, neq() { return api; }, order() { return api; }, limit() { return api; }, range() { return api; },
        insert(p) { op = 'insert'; payload = p; return api; }, upsert(p, o) { op = 'upsert'; payload = p; opts = o; return api; },
        update(p) { op = 'update'; payload = p; return api; }, delete() { op = 'delete'; return api; },
        single() { if (op === 'select') return real.single(); one = true; return Promise.resolve(run()); },
        maybeSingle() { return op === 'select' ? real.maybeSingle() : Promise.resolve(run()); },
        then(ok, ko) { return (op === 'select' ? Promise.resolve(real).then(x => x) : Promise.resolve(run())).then(ok, ko); } };
      return api; };
    return c; }; })();`;
const mock = fs.readFileSync(path.join(__dirname, 'mock6.js'), 'utf8').replace('window.__writes=[];', 'window.__T=T; window.__writes=[];') + stateful;

let fails = 0; const errs = [];
const ok = (name, cond, extra) => { console.log((cond ? 'OK    ' : 'FALLA ') + name + (cond || extra === undefined ? '' : ' → ' + extra)); if (!cond) fails++; };
const up = async url => { try { return (await fetch(url)).ok; } catch (e) { return false; } };

(async () => {
  let srv = null;
  if (!(await up(BASE + '/ideas.js'))) {
    srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: REPO, stdio: 'ignore', detached: false });
    for (let i = 0; i < 40 && !(await up(BASE + '/ideas.js')); i++) await new Promise(r => setTimeout(r, 150));
  }
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const wait = (p, ms = 500) => p.waitForTimeout(ms);
  const newPage = async (q, fixed) => {
    const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
    if (fixed) await ctx.clock.setFixedTime(fixed);
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: mock }));
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    p.on('dialog', d => d.accept());
    await p.goto(BASE + '/?' + q); await wait(p, 1300);
    return { p, ctx };
  };
  const openSheet = async (p, id) => { await p.evaluate(i => document.querySelector('[data-open=' + i + ']').click(), id); await wait(p, 800); };
  const txt = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }, sel);
  const waitTxt = async (p, sel, re, ms = 4000) => { const t0 = Date.now(); let t = ''; while (Date.now() - t0 < ms) { t = await txt(p, sel); if (re.test(t)) return t; await wait(p, 150); } return t; };

  // --- 1) Unidad: semanaPares con fechas fijas (en el navegador, con el mismo módulo que la app) ---
  {
    const { p, ctx } = await newPage('m=home&k=1');
    const u = await p.evaluate(async () => {
      const m = await import('/ideas.js');
      const d = (y, mo, da) => new Date(y, mo - 1, da, 12);
      const sem = dt => m.semanaPares(dt);
      const dom = sem(d(2027, 1, 3)), lun = sem(d(2026, 12, 28)), lun2 = sem(d(2027, 1, 4)), dom2 = sem(d(2027, 1, 10));
      const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
      let max = 0, minOk = true;
      for (let w = 0; w < 120; w++) { const s = m.semanaPares(new Date(2026, 11, 28 + 7 * w, 12)); for (const i of s.idx) { max = Math.max(max, i); } if (s.idx.length !== m.PARES_SEMANA) minOk = false; }
      return {
        mismaSemana: eq(dom.idx, lun.idx), distintaSemana: !eq(lun2.idx, lun.idx), dosSemanasSeguidas: !eq(dom2.idx, lun2.idx) || !eq(lun2.idx, lun.idx),
        maxIdx: max, largo: m.PARES.length, cuatro: minOk, fechas: [dom.idx, lun.idx, lun2.idx].map(x => x.join(','))
      };
    });
    ok('domingo 3-ene-2027 y lunes 28-dic-2026 son la misma semana (mismos índices)', u.mismaSemana, JSON.stringify(u.fechas));
    ok('lunes 4-ene-2027 es semana distinta', u.distintaSemana, JSON.stringify(u.fechas));
    ok('dos semanas seguidas dan índices distintos', u.dosSemanasSeguidas, JSON.stringify(u.fechas));
    ok('todos los índices de 120 semanas < 200 y < PARES.length (' + u.largo + ')', u.maxIdx < 200 && u.maxIdx < u.largo, 'max=' + u.maxIdx);
    ok('cada semana trae 4 pares', u.cuatro);
    await ctx.close();
  }

  // --- 2) Los 4 pares de la semana, uno a uno, y mensaje de listo (fecha fija: 1-ene-2027, cambia de mes) ---
  {
    const { p, ctx } = await newPage('m=home&k=1', new Date(2027, 0, 1, 12));
    await openSheet(p, 'esto');
    const exp = await p.evaluate(async () => (await import('/ideas.js')).semanaPares(new Date(2027, 0, 1, 12)).idx);
    let vistos = [];
    for (let n = 1; n <= 4; n++) {
      const t = await waitTxt(p, '#p-esto', new RegExp('par ' + n + ' de 4'));
      ok('muestra par ' + n + ' de 4', new RegExp('par ' + n + ' de 4').test(t), t.slice(0, 120));
      const cnt = await p.locator('#p-esto .estoOpt').count();
      ok('par ' + n + ' tiene dos opciones', cnt === 2, cnt);
      const lbl = await p.locator('#p-esto .estoOpt').first().innerText();
      vistos.push(lbl);
      await p.locator('#p-esto .estoOpt').first().click(); await wait(p, 900);
    }
    const listo = await waitTxt(p, '#p-esto', /¡Listo por esta semana!/);
    ok('mensaje de listo aparece tras los 4 pares', /¡Listo por esta semana!/.test(listo), listo.slice(0, 160));
    ok('mensaje indica lunes 4 de enero (cambio de mes)', /lunes 4 de enero/.test(listo), listo.match(/lunes[^.]*\./) ? listo.match(/lunes[^.]*\./)[0] : listo.slice(-120));
    ok('se muestran los 4 resultados', (await p.locator('#p-esto .estoDone').count()) >= 4, await p.locator('#p-esto .estoDone').count());
    ok('los pares de la semana son 4 índices distintos', new Set(exp).size === 4, exp.join(','));
    await ctx.close();
  }

  // --- 3) Sugerida: se guarda y aparece en "Mis preguntas"; "Otra" cambia la pregunta ---
  {
    const { p, ctx } = await newPage('m=home&k=1');
    await openSheet(p, 'quiz');
    const q1 = await txt(p, '#p-quiz .quizSug .q');
    ok('hay una pregunta sugerida visible', q1.length > 0, q1);
    const aria = await p.getAttribute('#p-quiz .quizSug input', 'aria-label');
    ok('input de la sugerida tiene aria-label', !!aria && aria.includes(q1), aria);
    const otraTxt = await p.locator('#p-quiz .quizSug button', { hasText: 'Otra' }).innerText();
    ok('botón "Otra" tiene texto', otraTxt.trim() === 'Otra', otraTxt);
    await p.locator('#p-quiz .quizSug button', { hasText: 'Otra' }).click(); await wait(p, 300);
    const q2 = await txt(p, '#p-quiz .quizSug .q');
    ok('"Otra" cambia la pregunta', q2 && q2 !== q1, q1 + ' | ' + q2);
    // Texto a medias: sigue ahí tras enfocar (no simula una actualización en vivo; eso lo cubre el guardado en render).
    await p.fill('#p-quiz .quizSug input', 'a medias');
    await p.evaluate(() => { const i = document.querySelector('#p-quiz .quizSug input'); i.focus(); });
    await wait(p, 400);
    const val = await p.inputValue('#p-quiz .quizSug input');
    ok('texto a medias en la sugerida se conserva al enfocar', val === 'a medias', val);
    await p.fill('#p-quiz .quizSug input', 'Respuesta de prueba');
    await p.locator('#p-quiz .quizSug button[type=submit]').click(); await wait(p, 1200);
    const mis = await waitTxt(p, '#p-quiz', new RegExp(q2.replace(/[?¿]/g, '\\$&')));
    ok('sugerida guardada aparece en "Mis preguntas"', mis.includes(q2), mis.slice(-200));
    await ctx.close();
  }

  // --- 4) Diseño: cada tarjeta de Juegos dice cómo van, y el duelo no corta palabras largas en 320 px ---
  {
    const { p, ctx } = await newPage('m=home&k=1');
    const lin = id => txt(p, '#hub-juegos [data-open=' + id + '] .jgLinea');
    await p.click('#tabbar [data-view=more]'); await p.click('[data-hub=juegos]'); await wait(p);
    ok('la tarjeta del reto muestra el reto', (await lin('reto')).length > 10, await lin('reto'));
    ok('la tarjeta de Esto o aquello muestra el par', /^Par 1 de 4$/.test(await lin('esto')), await lin('esto'));
    ok('la tarjeta del quiz cuenta lo que falta', /^2 por adivinar$/.test(await lin('quiz')), await lin('quiz'));
    await p.setViewportSize({ width: 320, height: 640 }); await openSheet(p, 'esto');
    const corta = await p.evaluate(() => { const b = [...document.querySelectorAll('#p-esto .estoOpt')]; b[0].textContent = 'Una vida sin preocupaciones'; b[1].textContent = 'Rompecabezas'; return b.some(x => x.scrollWidth > x.clientWidth + 1) || document.documentElement.scrollWidth > innerWidth; });
    ok('opciones largas caben en 320 px', !corta);
    await ctx.close();
  }

  await b.close();
  if (srv) srv.kill();
  const bad = errs.filter(e => !/favicon|ERR_|Failed to load resource/.test(e));
  ok('sin errores de consola', bad.length === 0, JSON.stringify(bad.slice(0, 5)));
  console.log(fails ? '\nFALLÓ: ' + fails : '\nTODO OK');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FALLA ' + e.message); process.exit(1); });
