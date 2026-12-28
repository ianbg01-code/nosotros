// Recuerdos, Privado y Planes: el chat solo baja si ya estabas abajo, y al cerrar no queda nada privado en la página.
// Uso: python3 -m http.server 8766   y   node pruebas/v-v2.js   (o PORT=xxxx)
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = `http://localhost:${process.env.PORT || 8766}/`;
let MOCK = fs.readFileSync(path.join(__dirname, 'mock6.js'), 'utf8');
if (!MOCK.includes('const colors=')) throw new Error('mock cambió');
MOCK = MOCK.replace('const colors=', 'window.__T=T; const colors=');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const errs = [];
const check = (name, ok, extra = '') => { console.log(`${ok ? 'OK   ' : 'FALLA'} ${name}${extra ? ' — ' + extra : ''}`); if (!ok) bad++; };

(async () => {
  const b = await chromium.launch();
  for (const dev of ['iPhone SE', 'iPhone 13', 'Pixel 7']) {
    console.log('--- ' + dev);
    const ctx = await b.newContext({ ...devices[dev], deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('dialog', d => d.accept());
    await p.goto(BASE + '?m=home&k=1'); await sleep(1300);
    const js = async (f, a) => { await p.evaluate(f, a); await sleep(700); };
    const click = s => js(s => document.querySelector(s).click(), s);
    const pin = async code => { for (const k of code) await p.evaluate(k => [...document.querySelectorAll('#pinPad .key')].find(x => x.textContent === k).click(), k); await sleep(800); };
    const refresh = () => js(() => window.__rt.forEach(h => h({})));
    const msg = (id, who) => js(([id, who]) => window.__T.letters.unshift({ id, user_id: who, to_user: 'u-a', kind: 'privada', body: 'SECRETO ' + id, opened_at: new Date().toISOString(), created_at: new Date().toISOString() }), [id, who]);
    const atEnd = () => p.evaluate(() => { const r = document.getElementById('privMsgForm').getBoundingClientRect(); return r.bottom <= innerHeight && r.top > 0; });

    await p.tap('#tabbar [data-view=memories]'); await sleep(400);
    await click('#memSeg [data-pane=private]'); await p.tap('#memSeg [data-pane=private]'); await sleep(600);
    await pin('1234'); await pin('1234');
    check('Privado: la nota de fotos ocupa todo el ancho', await p.evaluate(() => { const g = document.getElementById('privAlbum'); g.querySelectorAll('.thumb').forEach(x => x.remove()); const h = document.createElement('p'); h.className = 'hint'; h.textContent = 'x'; g.append(h); const ok = h.getBoundingClientRect().width > g.getBoundingClientRect().width - 2; h.remove(); return ok; }));
    for (let i = 0; i < 25; i++) await p.evaluate(i => window.__T.letters.push({ id: 100 + i, user_id: i % 2 ? 'u-a' : 'u-b', to_user: 'u-a', kind: 'privada', body: 'SECRETO viejo ' + i, opened_at: new Date().toISOString(), created_at: new Date().toISOString() }), i);
    await refresh(); await click('#privSeg [data-pane=pmsgs]');
    check('Mensajes abre abajo', await atEnd());
    await js(() => scrollTo(0, 150)); await msg(500, 'u-b'); await refresh();
    check('Leyendo arriba, un mensaje entrante no mueve la vista', await p.evaluate(() => Math.abs(scrollY - 150) < 3), String(await p.evaluate(() => scrollY)));
    await js(() => document.getElementById('privMsgForm').scrollIntoView({ block: 'end' })); await msg(501, 'u-b'); await refresh();
    check('Abajo, un mensaje entrante baja la vista', await atEnd());
    await js(() => scrollTo(0, 150)); await msg(502, 'u-a'); await refresh();
    check('Lo que mandas tú baja la vista', await atEnd());
    await p.fill('#privMsg', 'hola'); await p.tap('#privMsgForm button'); await sleep(300);
    check('El aviso no tapa el campo', await p.evaluate(() => document.getElementById('toast').getBoundingClientRect().bottom <= document.getElementById('privMsgForm').getBoundingClientRect().top));

    // Se abre un mensaje, se cierra, se usa otra hoja y se sale: nada privado queda.
    await p.locator('#privMsgs .bubble').last().click(); await sleep(700); await p.goBack(); await sleep(800);
    await click('#privSeg [data-pane=pphotos]'); await click('#privAlbum .thumb'); await p.goBack(); await sleep(800);
    await p.fill('#privMsg', 'BORRADOR', { force: true }).catch(() => p.evaluate(() => { document.getElementById('privMsg').value = 'BORRADOR'; }));
    await p.tap('#privLock'); await sleep(700);
    const resto = () => p.evaluate(() => ({ texto: /SECRETO/.test(document.body.innerHTML), foto: !!document.getElementById('viewImg').getAttribute('src'), borrador: document.getElementById('privMsg').value, lista: document.getElementById('privMsgs').children.length + document.getElementById('privAlbum').children.length }));
    let r = await resto();
    check('Al cerrar no queda texto, foto ni borrador privado', !r.texto && !r.foto && !r.borrador && !r.lista, JSON.stringify(r));
    // Igual al salir de Recuerdos, con otra hoja abierta en medio.
    await p.tap('#memSeg [data-pane=private]'); await sleep(600); await pin('1234');
    await click('#privSeg [data-pane=pmsgs]'); await p.locator('#privMsgs .bubble').last().click(); await sleep(700); await p.goBack(); await sleep(800);
    await p.tap('#tabbar [data-view=more]'); await sleep(400); await click('[data-open=settings]'); await click('#closeSheet');
    r = await resto();
    check('Al salir de Recuerdos no queda nada privado', !r.texto && !r.foto && !r.lista, JSON.stringify(r));

    // Planes: la lista se borra con Deshacer y los deseos limpian el link.
    await p.tap('#tabbar [data-view=plans]'); await sleep(400);
    await click('#planSeg [data-pane=shop]');
    const n = await p.locator('#shopList li').count();
    await p.tap('#shopList li:first-child > button:last-child'); await sleep(400);
    await p.tap('#undoBar button'); await sleep(400);
    check('Lista: Deshacer regresa el artículo', await p.locator('#shopList li').count() === n);
    await click('#planSeg [data-pane=wishes]'); await click('#wishAdd');
    await p.fill('#wishTitle', 'Libro'); await p.fill('#wishLink', 'Mira https://tienda.com/x.'); await click('#wishForm button');
    check('Deseo guardado con el link limpio', await p.evaluate(() => window.__writes.some(w => w[2].link === 'https://tienda.com/x')));
    check('Sin desborde horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await ctx.close();
  }
  await b.close();
  console.log('errores de consola:', JSON.stringify(errs));
  if (errs.length) bad++;
  console.log(bad ? `RESULTADO: ${bad} fallo(s)` : 'RESULTADO: todo OK');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
