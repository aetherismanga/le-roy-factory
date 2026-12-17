const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');

(async () => {
  const base = process.env.LRF_TEST_BASE || 'http://127.0.0.1:8765';
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM, args:['--no-sandbox']});
  try {
    for (const [label, viewport, path] of [
      ['PC', {viewport:{width:1440,height:950}}, '/univers.html'],
      ['Android', devices['Pixel 5'], '/univers.html'],
      ['iPhone layout', devices['iPhone 13'], '/univers-ios.html'],
    ]) {
      for (const [role, session, prop, bilt] of [
        ['admin', {isAdmin:true}, true, true],
        ['LRF autorisé', {sessionToken:'local-fixture',partenaires:['Molins / Propamsa','BILT']}, true, true],
        ['LRF non associé', {sessionToken:'local-fixture',partenaires:['BILT']}, false, true],
        ['public', null, false, false],
      ]) {
        const c = await browser.newContext({...viewport,serviceWorkers:"block"});
        await c.route('**/*', r => r.request().url().startsWith(base+'/') ? r.continue() : r.abort());
        await c.route('**/assets/js/pro-session-bridge.js*',r=>r.fulfill({contentType:'application/javascript',body:`window.LRF_PRO_SESSION={read:()=>(${JSON.stringify(session)})};`}));
        const p=await c.newPage();
        await p.goto(base+path,{waitUntil:'domcontentloaded'});
        await p.locator('[data-cat="outillages"]').click();
        const trigger=p.locator('#mobile-partner-trigger');
        if(await trigger.isVisible() && !(await p.locator('#partner-grid').isVisible())) await trigger.click();
        await p.waitForFunction(()=>window.LRF_PRO_SESSION?.read);
        assert.deepEqual(await p.evaluate(()=>window.LRF_PRO_SESSION.read()),session);
        const card=p.locator('[data-partner="Molins / Propamsa"] .access');
        await card.waitFor({state:'attached',timeout:8000});
        assert.equal(await card.evaluate(el=>!el.classList.contains('locked')),prop);
        await p.locator('button[data-partner="Molins / Propamsa"]').click({timeout:8000});
        assert.equal(await p.locator('#workspace-pro-badge').evaluate(el=>el.classList.contains('allowed')),prop);
        await p.goto(base+path+'?category=outillages&partner=bilt',{waitUntil:'domcontentloaded'});
        const actions=p.locator('.bilt-selection-actions');
        await actions.waitFor({state:'visible'});
        const links=await actions.getByRole('link').evaluateAll(els=>els.map(a=>a.getAttribute('href')));
        assert.deepEqual(links,bilt?['commande-bilt.html','commande-bilt.html#historique']:['tarifs-pro.html#bilt']);
        assert.equal(await p.locator('#workspace-pro-link').isVisible(),false);
        if(bilt){
          await Promise.all([p.waitForURL('**/commande-bilt.html#historique'),actions.getByRole('link',{name:'Historique BILT'}).click()]);
          assert.equal(await p.locator('#historique').count(),1);
        }
        await c.close();
        console.log(label,role,'PASS');
      }
    }
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
