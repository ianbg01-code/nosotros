// Arreglos de la auditoría en la app: node pruebas/auditoria-ui.js (servidor en :8766)
const { chromium, devices } = require('playwright'); const fs = require('fs');
let fails = 0; const ok = (l, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + l + (c ? '' : ' ' + x)); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  // Un ánimo con nombre raro ("constructor") en lo que mandó la pareja no debe romper Inicio.
  const mock = fs.readFileSync(__dirname + '/mock6.js', 'utf8').replace("{user_id:B,kind:'mood',value:'abrazo',created_at:iso(3)}", "{user_id:B,kind:'mood',value:'abrazo',created_at:iso(3)},{user_id:B,kind:'mood',value:'constructor',created_at:iso(2)},{user_id:B,kind:'ping',value:'__proto__',created_at:iso(2)}");
  ok('el mock tiene el ánimo raro', mock.includes("value:'constructor'"));
  await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: mock }));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8766/?m=home&k=1'); await p.waitForTimeout(1800);
  ok('Inicio carga con un ánimo "constructor" de la pareja', await p.evaluate(() => !document.getElementById('v-home').hidden && !!document.querySelector('.hubTile, .moods > *')), '');
  await p.tap('#hoyBtn'); await p.waitForTimeout(700);
  ok('la hoja "Hoy" abre sin errores', errs.length === 0, JSON.stringify(errs));
  // La sesión se cierra sola (sin tocar "Cerrar sesión"): se borran las copias del teléfono.
  // (El mock vuelve a entrar solo y crea copias nuevas "-u-a"; se revisa que las "-x" de antes ya no estén.)
  await p.evaluate(() => { localStorage.setItem('nosotros-fotos-x', '1'); localStorage.setItem('nos-hoy-visto-x', '1'); localStorage.setItem('nos-portada-x', '1'); localStorage.setItem('otra-cosa', '1'); });
  await p.evaluate(() => window.__authCb('SIGNED_OUT', null)); await p.waitForTimeout(800);
  const ls = await p.evaluate(() => Object.keys(localStorage));
  ok('al cerrarse la sesión sola se borran fotos, visto y portada', !ls.some(k => /^(nosotros-fotos-|nos-hoy-visto-|nos-portada-)x$/.test(k)), JSON.stringify(ls));
  ok('lo demás de localStorage se queda', ls.includes('otra-cosa'));
  ok('sin errores de consola', errs.length === 0, JSON.stringify(errs));
  await ctx.close();

  // Huella: con candado y sin abrir Privado, activar Face ID / huella primero pide el PIN.
  const c2 = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  await c2.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/mock6.js', 'utf8') }));
  await c2.addInitScript(() => {
    localStorage.setItem('nos-lock-test', '1');
    window.PublicKeyCredential = { isUserVerifyingPlatformAuthenticatorAvailable: async () => true };
    window.__creates = 0; navigator.credentials.create = async () => { window.__creates++; return { rawId: new Uint8Array([1, 2, 3]).buffer }; };
  });
  const q = await c2.newPage(); const e2 = []; q.on('pageerror', e => e2.push(e.message));
  await q.goto('http://localhost:8766/?m=home&k=1'); await q.waitForTimeout(1500);
  // Crea un PIN con la propia app (queda cerrado al terminar, como en Ajustes).
  await q.evaluate(() => document.getElementById('lockReset').click()); await q.waitForTimeout(400);
  const teclea = async pin => { for (const d of pin) { await q.evaluate(d => [...document.querySelectorAll('#pinPad button')].find(x => x.textContent.trim() === d).click(), d); await q.waitForTimeout(60); } await q.waitForTimeout(500); };
  q.on('dialog', d => d.dismiss());
  await teclea('1357'); await teclea('1357'); await q.waitForTimeout(600);
  const hayPin = await q.evaluate(() => Object.keys(localStorage).some(k => (localStorage.getItem(k) || '').includes('"hash"')));
  ok('se creó el PIN', hayPin);
  await q.evaluate(() => document.getElementById('bioToggle').click()); await q.waitForTimeout(500);
  const st = await q.evaluate(() => ({ creates: window.__creates, pin: document.querySelector('.panel.on')?.id, title: document.getElementById('pinTitle').textContent }));
  ok('activar huella sin abrir Privado pide el PIN y no registra nada todavía', st.creates === 0 && st.title === 'Escribe tu PIN', JSON.stringify(st));
  await teclea('1357'); await q.waitForTimeout(800);
  ok('con el PIN correcto ya se activa', await q.evaluate(() => window.__creates) === 1);
  ok('sin errores de página', e2.length === 0, JSON.stringify(e2));
  await b.close();
  console.log(fails ? fails + ' FALLAS' : 'TODO BIEN'); process.exit(fails ? 1 : 0);
})();
