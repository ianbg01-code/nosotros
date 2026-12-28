// Mejoras de Recuerdos, Privado, cartas, fotos, pregunta, deseos y corazón de Hoy (mock6.js con ajustes).
// Uso: python3 -m http.server 8766   y   node pruebas/m2-recuerdos-ui.js
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = `http://localhost:${process.env.PORT || 8766}/`;
// Se expone la base simulada y se hace que abrir una carta, borrar y fallar se comporten como en la real.
function patch(src) {
  const rep = (a, b) => { if (!src.includes(a)) throw new Error('mock cambió: ' + a); src = src.replace(a, b); };
  rep("const colors=", "window.__T=T; window.__dels=[]; window.__fail={}; const colors=");
  rep("delete(){return api}", "delete(){window.__dels.push(table);return api}");
  rep("insert(row){return w('insert',row)}", "insert(row){if(window.__fail[table]){const o={select(){return o},single(){return Promise.resolve({data:null,error:{message:'TypeError: Failed to fetch'}})},then(f){return Promise.resolve({data:null,error:{message:'TypeError: Failed to fetch'}}).then(f)}};return o}return w('insert',row)}");
  rep("rpc:(n)=>{", "rpc:(n,a)=>{if(n==='open_letter'){const i=T.sealed.findIndex(l=>l.id===a.p_id);if(i>=0){const l=T.sealed.splice(i,1)[0];T.letters.push(Object.assign({user_id:B,to_user:A,body:'Secreto nuevo',opened_at:iso(0)},l));}return Promise.resolve({data:null,error:null})}");
  return src;
}
const MOCK = patch(fs.readFileSync(path.join(__dirname, 'mock6.js'), 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const errs = [];
const check = (name, ok, extra = '') => { console.log(`${ok ? 'OK   ' : 'FALLA'} ${name}${extra ? ' — ' + extra : ''}`); if (!ok) bad++; };

(async () => {
  const b = await chromium.launch();
  const open = async (q = 'm=home&k=1') => {
    const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('dialog', d => { p.__last = d.message(); d.accept(); });
    await p.goto(BASE + '?' + q); await sleep(1300);
    return { ctx, p };
  };
  const toast = p => p.textContent('#toast');
  const refresh = async p => { await p.evaluate(() => window.__rt.forEach(h => h({}))); await sleep(900); };
  const closeSheet = async p => { await p.evaluate(() => { if (document.getElementById('overlay').classList.contains('open')) document.getElementById('closeSheet').click(); }); await sleep(800); };
  const pin = async (p, code) => { for (const k of code) await p.evaluate(k => [...document.querySelectorAll('#pinPad .key')].find(x => x.textContent === k).click(), k); await sleep(800); };
  const tab = async (p, v) => { await p.tap(`#tabbar [data-view=${v}]`); await sleep(400); };
  const seg = async (p, id, pane) => { await p.evaluate(([i, k]) => document.querySelector(`#${i} [data-pane=${k}]`).click(), [id, pane]); await sleep(400); };
  const panel = p => p.evaluate(() => document.getElementById('overlay').classList.contains('open') ? document.querySelector('.panel.on')?.id : null);

  { // Hoy
    const { ctx, p } = await open();
    await p.tap('#hoyBtn'); await sleep(700);
    const txt = await p.$$eval('.hoyItem .hoyT', x => x.map(e => e.textContent));
    check('Hoy: la privada no sale como carta y las selladas sí', txt.includes('Te mandó algo en Privado') && txt.includes('Te escribió 2 cartas'), txt.join(' | '));
    check('Hoy: ninguna fila queda muerta', (await p.$$('.hoyItem[disabled]')).length === 0);
    await p.evaluate(() => [...document.querySelectorAll('.hoyItem')].find(x => x.textContent.includes('Privado')).click()); await sleep(900);
    check('Hoy: lo de Privado pide el candado', await panel(p) === 'p-pin', await panel(p));
    await ctx.close();
  }
  { // Notita al volver a la app
    const { ctx, p } = await open('m=home');
    await p.evaluate(() => window.__T.sealed.push({ id: 99, kind: 'nota', from_name: 'Concha', created_at: new Date().toISOString() }));
    await refresh(p);
    check('Notita sorpresa sale en la primera recarga', await p.evaluate(() => !document.getElementById('surprise').hidden));
    await p.keyboard.press('Escape'); await sleep(600);
    check('Escape cierra la notita', await p.evaluate(() => document.getElementById('surprise').hidden));
    await ctx.close();
  }
  { // PIN desde Ajustes y mensajes privados
    const { ctx, p } = await open('m=home');
    await tab(p, 'more');
    await p.evaluate(() => document.querySelector('[data-open=settings]').click()); await sleep(700);
    await p.evaluate(() => document.getElementById('lockReset').click()); await sleep(700);
    await pin(p, '1234'); await pin(p, '1234');
    await closeSheet(p);
    await tab(p, 'memories'); await p.tap('#memSeg [data-pane=private]'); await sleep(700);
    check('Crear PIN en Ajustes no deja Privado abierto', await panel(p) === 'p-pin', await panel(p));
    await pin(p, '1234');
    check('Con el PIN se entra a Privado', await p.evaluate(() => !document.getElementById('pane-private').hidden));
    await seg(p, 'memSeg', 'album');
    await p.evaluate(() => window.__T.sealed.push({ id: 98, kind: 'privada', from_name: 'Concha', created_at: new Date().toISOString() }));
    await refresh(p);
    check('Puntito en Privado con mensaje sin leer', await p.evaluate(() => document.querySelector('#memSeg [data-pane=private]').classList.contains('hasNew')));
    await p.tap('#memSeg [data-pane=private]'); await sleep(1200); await seg(p, 'privSeg', 'pmsgs');
    const msgs = await p.textContent('#privMsgs');
    check('El mensaje nuevo se abre aunque el candado ya estaba abierto', msgs.includes('Secreto nuevo') && !msgs.includes('Abriendo'));
    await p.tap('#privMsgs .bubble'); await sleep(700);
    check('El mensaje privado no se titula "Carta"', await p.textContent('#readTitle') === 'Solo para ustedes', await p.textContent('#readTitle'));
    await closeSheet(p);
    await ctx.close();
  }
  { // PIN equivocado: intentos y cuenta regresiva
    const { ctx, p } = await open('m=home');
    await tab(p, 'memories'); await p.tap('#memSeg [data-pane=private]'); await sleep(700);
    await pin(p, '1234'); await pin(p, '1234'); await seg(p, 'memSeg', 'album'); await tab(p, 'home'); await tab(p, 'memories');
    await p.tap('#memSeg [data-pane=private]'); await sleep(700);
    for (let i = 0; i < 3; i++) await pin(p, '0000');
    check('Avisa cuántos intentos quedan', /Quedan 2 intentos/.test(await p.textContent('#pinMsg')), await p.textContent('#pinMsg'));
    await pin(p, '0000'); await pin(p, '0000');
    const a = await p.textContent('#pinMsg'); await sleep(2100); const c = await p.textContent('#pinMsg');
    check('La espera cuenta hacia atrás', /Espera \d+ s/.test(a) && a !== c, `${a} → ${c}`);
    await ctx.close();
  }
  { // Deseos: link pegado
    const { ctx, p } = await open('m=home');
    const add = async (link) => {
      await tab(p, 'plans'); await seg(p, 'planSeg', 'wishes'); await p.evaluate(() => document.getElementById('wishAdd').click()); await sleep(600);
      await p.fill('#wishTitle', 'Bolsa'); await p.fill('#wishLink', link);
      await p.evaluate(() => { window.__writes.length = 0; document.querySelector('#wishForm button').click(); }); await sleep(800);
      const r = await p.evaluate(() => window.__writes.find(w => w[1] === 'wishes')); await closeSheet(p); return r && r[2].link;
    };
    const l1 = await add('liverpool.com.mx/bolsa'); check('Link sin https:// se acepta', l1 === 'https://liverpool.com.mx/bolsa', String(l1));
    const l2 = await add('Mira esto https://tienda.mx/p?id=3.'); check('De un texto pegado se saca el link', l2 === 'https://tienda.mx/p?id=3', String(l2));
    const l3 = await add('la tienda azul'); check('Texto que no es link avisa', l3 === undefined && /link/.test(await toast(p)), await toast(p));
    await ctx.close();
  }
  { // Fotos: ilegible y momento que falla
    const { ctx, p } = await open('m=home');
    await p.evaluate(() => document.querySelector('[data-open=moment]').click()); await sleep(600);
    await p.setInputFiles('#momFile', { name: 'x.heic', mimeType: 'image/heic', buffer: Buffer.from('no soy una foto') }); await sleep(500);
    check('Foto ilegible avisa en español al elegirla', /No pude leer esa foto/.test(await toast(p)), await toast(p));
    await p.fill('#momTitle', 'Viaje'); await p.tap('#momentForm button[type=submit]'); await sleep(900);
    check('Y al guardar tampoco sale el error en inglés', /No pude leer esa foto/.test(await toast(p)), await toast(p));
    await p.setInputFiles('#momFile', path.join(__dirname, '..', 'icons', 'icon-192.png'));
    await p.evaluate(() => { window.__fail.moments = true; window.__dels.length = 0; });
    await p.tap('#momentForm button[type=submit]'); await sleep(1500);
    check('Si el momento no se guarda, se quita la foto subida', (await p.evaluate(() => window.__dels)).includes('photos'));
    check('El error de red sale en español', /Sin conexión/.test(await toast(p)), await toast(p));
    check('No deja fechas futuras', await p.evaluate(() => !!document.getElementById('momDate').max));
    await ctx.close();
  }
  { // Pregunta de ayer, borrador, calendario y cartas
    const { ctx, p } = await open('m=home');
    await p.evaluate(() => {
      const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Monterrey' }).format(new Date(Date.now() - 864e5));
      window.__T.answers.push({ user_id: 'u-a', qday: d, answer: 'Mía de ayer' }, { user_id: 'u-b', qday: d, answer: 'Suya de ayer' });
    });
    await p.fill('#qBody textarea', 'a medias'); await p.evaluate(() => document.activeElement.blur());
    await refresh(p);
    check('Un refresco no borra la respuesta a medias', await p.inputValue('#qBody textarea') === 'a medias');
    check('Avisa que respondió la de ayer', /Concha respondió la de ayer/.test(await p.textContent('.qPast summary')));
    await p.tap('.qPast summary'); await sleep(300);
    check('Se pueden leer las de ayer', (await p.textContent('.qPast')).includes('Suya de ayer'));
    await tab(p, 'memories'); await seg(p, 'memSeg', 'letters');
    await p.tap('#lettersIn .env.locked'); await sleep(300);
    check('La carta sellada dice cuándo se abre', /Se abre/.test(await toast(p)), await toast(p));
    await p.tap('#memAdd'); await sleep(600);
    await p.evaluate(() => document.querySelector('#writeSeg [data-kind=nota]').click());
    check('El botón dice lo que hace con la notita', await p.textContent('#writeForm button[type=submit]') === 'Esconder notita');
    await ctx.close();
  }
  await b.close();
  console.log('errores de consola:', JSON.stringify(errs));
  if (errs.length) bad++;
  console.log(bad ? `RESULTADO: ${bad} fallo(s)` : 'RESULTADO: todo OK');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
