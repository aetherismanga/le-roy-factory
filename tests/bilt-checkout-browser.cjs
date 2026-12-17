'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium,devices}=require('playwright');
const executablePath=process.env.CHROMIUM_PATH||undefined;
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const content={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json'};
const customer={clientId:'fixture-customer',codeClient:'LRF-99999',societe:'Test Mondial',emails:['pro@example.test'],phones:['0123456789'],contacts:[{id:'principal',name:'Contact de test',email:'pro@example.test',telephone:'0123456789'}],adresse:'1 place du Test, 34000 Montpellier, France',deliveryAddress:{street:'1 place du Test',postalCode:'34000',city:'Montpellier',country:'France'}};
const shippingEmail={from:'agence@example.test',to:'bilt@example.test',replyTo:['agence@example.test']};
const discount={source:'segment_negoce',percent:10};
const catalog={groups:['NOX CLIP'],products:[{ref:'BSA023',group:'NOX CLIP',name:'NOX CLIP 2,0 mm',format:'200 uds',packQty:18,minQty:1,packUnit:'Sacs',net:92.88,finalUnit:83.59,finalPackageUnit:4.64,discountPercent:10,packagePriceIndicative:true}]};
const sentId='agent-'+ '6792'.repeat(30);
const mk=(admin,preview,sent)=>({success:true,checkoutVersion:1,shippingEmail,adminOrder:admin&&!preview,adminPreview:preview,adminControls:admin,mailBlocked:preview,firstOrder:false,pendingFirstOrder:null,catalog,discount,customer:preview?{...customer,clientId:'ADMIN',societe:'Mode tarifs',codeClient:'ADMIN-BILT',adresse:''}:customer,history:sent?[{id:sentId,status:'sent',statusLabel:'Envoyée à BILT',createdAt:'2026-12-17T10:00:00Z',sentAt:'2026-12-17T10:00:00Z',itemCount:1,totalFinal:334.36,totalNet:371.52,discountPercent:10,deliveryAddress:customer.deliveryAddress}]:[]});
const stub='window.LRF_PRO_SESSION={read:()=>({sessionToken:"'+ 'a'.repeat(43) +'",isAdmin:false,codeClient:"LRF-99999"}),restore:async()=>null};';
const server=http.createServer(async(req,res)=>{
  const rel=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname).replace(/^\/+/, '');
  const abs=path.resolve(root,rel);if(!abs.startsWith(root+'/')){res.writeHead(404).end();return}
  if(rel==='assets/js/pro-session-bridge.js'){res.writeHead(200,{'Content-Type':'application/javascript'}).end(stub);return;}
  if(rel==='assets/js/bilt-admin-preview-bridge.js'){res.writeHead(200,{'Content-Type':'application/javascript'}).end('');return;}
  try{const b=await fs.readFile(abs);res.writeHead(200,{'Content-Type':content[path.extname(abs)]||'application/octet-stream'}).end(b);}
  catch{res.writeHead(404).end();}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  const browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
  try {
    for(const mode of process.env.BILT_TEST_HISTORY_ONLY ? ['admin'] : ['customer','admin']) {
      const page=await browser.newPage({...devices['Galaxy S9+'],serviceWorkers:'block'});
      let chosen=false,sent=false; const submitted=[],pageErrors=[],historyRequests=[];
      page.on('pageerror',e=>pageErrors.push(e.message));
      page.on('dialog',d=>void d.accept());
      await page.route('**/*',async r=>{
        const url=new URL(r.request().url());
        if(url.hostname==='127.0.0.1')return r.continue();
        if(url.pathname==='/biltOrder'&&r.request().method()==='POST'){
          const p=r.request().postDataJSON();let body;
          if(p.action==='admin-history'){
            historyRequests.push(p.origin);
            const row=(id,origin)=>({id,origin,company:'Client test',status:'sent'});
            const rows=[row('fixture-jerome','jerome'),row('fixture-corinne','corinne'),row('fixture-client'+'6792'.repeat(30),'client'),...(sent?[row(sentId,'jerome')]:[])];
            body={success:true,rows:rows.filter(r=>p.origin==='all'||(p.origin==='agency'&&['jerome','corinne'].includes(r.origin))||p.origin===r.origin),nextCursor:null};
          }else if(p.action==='admin-lookup')body={success:true,clients:[{company:customer.societe,city:'Montpellier',code:customer.codeClient}]};
          else if(p.action==='admin-client'){chosen=true;body=mk(true,false,sent);}
          else if(p.action==='submit'||p.action==='admin-submit'){submitted.push(p);sent=true;body={success:true,sent:true,orderId:sentId,totalFinal:334.36,discountPercent:10};}
          else body=mk(mode==='admin',mode==='admin'&&!chosen,sent);
          return r.fulfill({json:body,headers:{'Access-Control-Allow-Origin':'*'}});
        }
        if(url.pathname==='/biltOrder'&&r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
        return r.abort();
      });
      await page.goto('http://127.0.0.1:'+port+'/commande-bilt.html'+(mode==='admin'?'?vue=commandes#historique':''));
      await page.locator('[data-ref="BSA023"]').waitFor({timeout:8000});
      await page.waitForLoadState('networkidle');
      if(mode==='admin'){
        await page.getByText(new RegExp('^fixture-client')).waitFor({state:'attached'});
        assert.deepEqual((await page.locator('.historytable th').allTextContents()).slice(0,4),['Client','Saisi par','Commande','Date']);
        assert.equal(await page.locator('#bp-history-title').innerText(),'Commandes clients · BILT');
        assert.equal(await page.locator('#bp-history-origin').inputValue(),'all');
        await page.locator('#bp-history-origin').selectOption('agency');
        await page.getByText('fixture-jerome',{exact:true}).waitFor({state:'attached'});
        assert.equal(await page.getByText('fixture-corinne',{exact:true}).count(),1);
        assert.equal(await page.getByText(new RegExp('^fixture-client')).count(),0);
        await page.locator('#bp-history-origin').selectOption('corinne');
        await page.getByText('fixture-corinne',{exact:true}).waitFor({state:'attached'});
        assert.equal(await page.getByText('fixture-jerome',{exact:true}).count(),0);
        await page.locator('#bp-history-origin').selectOption('all');
        await page.getByText(new RegExp('^fixture-client')).waitFor({state:'attached'});
      }else{
        assert.equal(await page.locator('#bp-history-origin').isVisible(),false);
        assert.deepEqual(historyRequests,[]);
      }
      if (mode==='admin' && process.env.BILT_TEST_HISTORY_ONLY) {
        const historyRow=page.locator('.historytable tbody tr').filter({hasText:'fixture-client'});
        assert.deepEqual((await historyRow.locator('.history-label').allTextContents()).slice(0,4),['Client','Saisi par','Commande','Date']);
        const longRef=historyRow.locator('.history-id');
        assert.equal(await longRef.isVisible(),false);
        const details=historyRow.locator('summary');
        await details.focus();
        await details.press('Enter');
        assert.equal(await longRef.isVisible(),true);
        assert.equal(await historyRow.evaluate(el=>el.scrollWidth>el.clientWidth),false);
        assert.equal(await historyRow.evaluate(el=>getComputedStyle(el.querySelector('td')).display),'grid');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false);
        await details.press('Enter');
        assert.equal(await longRef.isVisible(),false);
        console.log('admin: historique mobile, filtres, référence longue repliée et ouverture au clavier');
        await page.close();
        continue;
      }
      const qty=page.locator('[data-qty="BSA023"]');
      await qty.evaluate(e=>{e.value='4';e.dispatchEvent(new Event('input',{bubbles:true}));});
      assert.equal(await page.locator('[data-qty="BSA023"]').inputValue(),'4');
      await page.locator('[data-add="BSA023"]').click();
      assert.match(await page.locator('#cart-summary').innerText(),/334,36/);
      assert.doesNotMatch(await page.locator('#cart-summary').innerText(),/Simulation/i);
      await page.locator('#bp-cart-jump').click();
      assert.equal(submitted.length,0);
      if(mode==='admin'){
        await page.locator('#bp-client-query').evaluate(e=>{e.value='Test Mon';e.dispatchEvent(new Event('input',{bubbles:true}));});
        await page.locator('#bp-client-search').locator('button[type="submit"]').click();
        await page.getByRole('button',{name:/Test Mondial/}).click();
        assert.match(await page.locator('#cart-summary').innerText(),/334,36/);
      }
      if(mode==='admin')await page.locator('#bp-cart-jump').click();
      await page.locator('#bp-checkout').waitFor({state:'visible'});
      assert.match(await page.locator('#bp-shipping-email').innerText(),/bilt@example.test/);
      await page.locator('#bp-override-address').check();
      const alternate={street:'35 rue du Chantier test',complement:'Bâtiment B',postalCode:'34000',city:'Montpellier',country:'France'};
      for(const [key,value] of Object.entries(alternate))await page.locator('[data-address="'+key+'"]').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},value);
      await page.locator('#note').waitFor({state:'visible',timeout:8000});
      await page.locator('#note').evaluate(e=>{e.value='Créneau test 9 h. Ne pas sonner.';e.dispatchEvent(new Event('input',{bubbles:true}));});
      assert.equal(submitted.length,0);
      await page.locator('#bp-cc').evaluate(e=>{e.value='copies@example.test';});
      await page.locator('#note').evaluate(e=>{e.value='界'.repeat(800);});
      await page.locator('#bp-mail-draft').click();
      const draft=await page.getByRole('textbox',{name:'Brouillon à copier'}).inputValue();
      assert.match(draft,/À : bilt@example.test/);
      assert.match(draft,/Cc : jerome@leroyfactory.fr, copies@example.test/);
      assert.match(draft,/35 rue du Chantier test/);
      assert.equal(submitted.length,0);
      assert.equal(await page.getByText(sentId,{exact:true}).count(),0);
      await page.locator('#bp-cc').evaluate(e=>{e.value='';});
      await page.locator('#note').evaluate(e=>{e.value='Créneau test 9 h. Ne pas sonner.';});
      await page.locator('#bp-agency-option summary').click();
      await page.locator('#submit-order').click();
      await page.getByText(sentId,{exact:true}).waitFor({state:'attached',timeout:8000});
      assert.equal(submitted.length,1);
      const submittedOrder=submitted[0];
      assert.deepEqual(submittedOrder.items,[{ref:'BSA023',quantity:4}]);
      assert.deepEqual(submittedOrder.deliveryAddress,alternate);
      assert.equal(submittedOrder.note,'Créneau test 9 h. Ne pas sonner.');
      assert.equal(submittedOrder.expectedTotalCents,33436);
      assert.equal(submittedOrder.expectedClientId,customer.clientId);
      assert.deepEqual(pageErrors,[]);
      console.log(mode+': total correct, preview non envoyée, commentaire, une validation fictive et historique');
      await page.close();
    }
  }finally{await browser.close();server.close();}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});
