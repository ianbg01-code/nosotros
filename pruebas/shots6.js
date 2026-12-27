const { chromium, devices } = require('playwright');
const fs = require('fs');
const SHEETS = (process.env.SHEETS || 'manual:k=1,checkin:k=2,frasco:k=1').split(',').map(x=>x.split(':'));
(async () => {
  const b = await chromium.launch(); const out=__dirname+'/shots6'; fs.mkdirSync(out,{recursive:true});
  let bad=0;
  for (const [dev,name] of [[devices['iPhone 13'],'iphone'],[devices['iPhone SE'],'se'],[devices['Pixel 7'],'android']]) {
    const ctx = await b.newContext({ ...dev, deviceScaleFactor: 1 });
    await ctx.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname+'/mock6.js','utf8') }));
    const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
    const shot = async n => { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${name}-${n}.png` }); if (await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) errs.push('overflow '+n); };
    for (const [sheet,q] of SHEETS) for (const e of ['', '&e=1']) {
      await p.goto('http://localhost:8766/?m=home&'+q+e); await p.waitForTimeout(1200);
      if (e) await shot('home-e'); else if (sheet===SHEETS[0][0]) await shot('home');
      await p.tap('#tabbar [data-view=more]'); await p.evaluate(n=>document.querySelector('#v-more [data-open='+n+']').click(), sheet); await shot(sheet+(e?'-falta':''));
      if (!e) { await p.evaluate(()=>document.getElementById('sheet').scrollTo(0,9999)); await shot(sheet+'-bottom'); }
    }
    console.log(name, errs); bad+=errs.length; await ctx.close();
  }
  await b.close(); process.exit(bad?1:0);
})();
