// llaves.html en navegador (abre el archivo directo): node pruebas/m4-llaves.mjs
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright')); }
let fails = 0;
const ok = (l, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + l + (c ? '' : ' ' + x)); if (!c) fails++; };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 375, height: 667 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => m.type() === 'error' && errors.push(m.text()));
// Se sirve por https simulado: crypto.subtle pide un origen seguro.
await page.route('https://llaves.test/**', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(new URL('../llaves.html', import.meta.url), 'utf8') }));
await page.goto('https://llaves.test/llaves.html');
await page.click('#gen');
await page.waitForFunction(() => document.getElementById('priv').value);
ok('crea las llaves', (await page.inputValue('#pub')).length === 87 && (await page.inputValue('#priv')).length === 43);
await page.click('#genCron');
const sql = await page.inputValue('#sql'), secret = await page.inputValue('#cron');
ok('SQL con secreto, espera y reintento', sql.includes(secret) && sql.includes('timeout_milliseconds := 30000') && sql.includes("'0 15,17 * * *'"));
await page.fill('#cron', "abc'); drop table x; --");
ok('secreto raro no genera SQL', (await page.inputValue('#sql')) === '' && /no sirve/.test(await page.textContent('#aviso')));
await page.fill('#cron', 'a'.repeat(43));
ok('pegar el secreto de antes genera el SQL', (await page.inputValue('#sql')).includes('a'.repeat(43)));
const small = await page.$$eval('button', b => b.filter(x => x.offsetHeight < 44).length);
ok('botones de 44px o más', small === 0);
ok('sin desbordar a lo ancho', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
ok('sin errores', !errors.length, errors.join(' | '));
await browser.close();
process.exit(fails ? 1 : 0);
