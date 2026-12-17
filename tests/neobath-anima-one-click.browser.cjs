const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { readFileSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const { gunzipSync } = require('node:zlib');
const origin = 'https://neobath-fixture.invalid';
const root = resolve(__dirname, '..');
const mime = { '.js':'text/javascript', '.mjs':'text/javascript', '.html':'text/html', '.css':'text/css', '.json':'application/json' };
const agent = {uid:'synthetic-agent',email:'jerome@leroyfactory.fr'};
const release = resolve(process.env.ANIMA_STUDIO_DIST || resolve(root, 'functions/neobath-anima/studio-dist'));
const studioModule = view => gunzipSync(readFileSync(resolve(release, view === 'atelier' ? 'app.js.gz' : 'accueil.js.gz'))).toString('utf8');
const readAsset = path => readFileSync(resolve(release,path),'utf8');

async function prepare(page,{mode='agent'}={}){
 const calls=[];
 const isAgent=mode!=='public';
 const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST, OPTIONS'};
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()), pathname=u.pathname;
  if(u.origin===origin){
   assert.doesNotMatch(pathname,/neobath-anima-guided/,'The former guided assets must not be loaded.');
   try{return await r.fulfill({body:await readFile(resolve(root,'.'+pathname)),contentType:mime[extname(pathname)]||'application/octet-stream'});}catch{return r.fulfill({status:404});}
  }
  if(u.hostname==='www.gstatic.com'&&/firebase-(app|auth)\.js$/.test(pathname)){
   const body = pathname.endsWith('auth.js')
     ? `const user=${isAgent?`{...${JSON.stringify(agent)},getIdToken:async()=>'fixture-id-token'}`:'null'}; export const getAuth=()=>({currentUser:user}); export const signOut=async()=>{}; export function onIdTokenChanged(_,callback){queueMicrotask(()=>callback(user));queueMicrotask(()=>callback(user));return ()=>{}}`
     : 'export const getApps=()=>[], initializeApp=()=>({});';
   return r.fulfill({body,contentType:'text/javascript',headers:cors});
  }
  if(pathname.endsWith('/neobathAnimaApplication')){
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const body=r.request().postDataJSON();calls.push(body);
   assert.equal(r.request().headers().authorization, 'Bearer fixture-id-token');
   await new Promise(x=>setTimeout(x,120));
   if(mode==='denied')return r.fulfill({status:403,json:{error:'Accès de test refusé.'},headers:cors});
   if(body.action==='authorize')return r.fulfill({json:{success:true},headers:cors});
   if(body.action!=='application')return r.fulfill({json:{success:true},headers:cors});
   const view=body.view;
   const page = view==='atelier' ? 'atelier' : 'accueil';
   const data={success:true,engine:'studio-one',view,html:readAsset(page+'.html'),css:readAsset(page+'.css'),module:studioModule(view),catalogue:JSON.parse(readAsset('catalogue.json')),visuals:JSON.parse(readAsset('visuals.json')),identity:agent};
   return r.fulfill({json:data,headers:cors});
  }
  if(u.hostname==='leroyfactory.fr'&&pathname.startsWith('/assets/')){
   try{return await r.fulfill({body:await readFile(resolve(root,'.'+pathname)),headers:cors});}catch{return r.fulfill({status:404,headers:cors});}
  }
  return r.abort();
 });
 return calls;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
 try{
 for(const [name,options] of [['PC',{viewport:{width:1366,height:850}}],['Android',devices['Pixel 7']],['iPhone (viewport)',devices['iPhone 13']]]) {
   const context=await browser.newContext({...options,serviceWorkers:'block'}),page=await context.newPage();
   page.setDefaultTimeout(9000);
   const calls=await prepare(page);
   page.on('pageerror', e=>console.error(e));
   await page.goto(origin+'/configurateurs.html',{waitUntil:'domcontentloaded'});
   await page.getByRole('link',{name:'Ouvrir le studio ANIMA'}).click();
   const studio=page.frameLocator('#anima-private-host iframe');
   const button=(name)=>studio.getByRole('button',{name,exact:true});
   const next=studio.locator('#next');
   const step=async text=>{
     await studio.locator('body[data-view="wizard"]').waitFor();
     assert.equal(await studio.locator('#step-title').textContent(),text);
   };
   await button('Nouveau projet').waitFor();
   assert.equal(await studio.locator('#landing-image').getAttribute('alt'),'ANIMA Pura 80 en Rovere Alba, pack expo');
   assert.equal(await studio.locator('#wizard-panel').isVisible(),false);
   assert.equal(await studio.locator('#direct-atelier').isVisible(),false);
   await page.waitForFunction(()=>typeof document.querySelector('#anima-private-host iframe')?.contentDocument?.querySelector('#new-project')?.onclick==='function');
   await button('Nouveau projet').click();


   await step('Le modèle');
   const pura=await studio.locator('[data-model]').count();
   assert.ok(pura>=8);
   await studio.locator('[data-anima-facade="RIBELLE"]').click();
   const ribelle=await studio.locator('[data-model]').count();
   assert.ok(ribelle>=8);
   await studio.locator('[data-model]').first().click();
   await next.click();
   await step('Dimensions & finition');
   await studio.locator('[data-width="80"]').click();
   await studio.locator('[data-swatch="finish"][data-value="rovere-alba"]').click();
   await next.click();
   await step('Le plan & la vasque');
   const basins=await studio.locator('[data-choice]').count();
   
   assert.ok(basins>=5);
   await studio.locator('[data-choice=tk80-integrated-top]').click();
   await next.click();
   await step('La colonne');
   assert.ok(await studio.locator('[data-choice]').count()>=3);
   await next.click();
   await step('Le miroir');
   const mirrors=await studio.locator('[data-choice]').count();
   assert.ok(mirrors>=8);
   await studio.locator('[data-choice]:not([data-choice="none"])').first().click();
   await next.click();
   await studio.locator('body[data-view="quote"]').waitFor();
   assert.equal(await studio.locator('#quote-heading').textContent(),'Votre composition.');
   assert.equal(await studio.locator('#open-3d').isVisible(),false);
   assert.equal(await studio.locator('#quote-photoreal').isVisible(),false);
   assert.ok((await studio.locator('#quote-lines').textContent()).includes('80'));
   assert.equal(await studio.locator('#edit-choices').getAttribute('hidden'),null);
   await studio.locator('#edit-choices').dispatchEvent('click');
   await step('Le miroir');
   await studio.locator('#return-home').dispatchEvent('click');
   await button('Reprendre mon projet en cours').click();
   await step('Le miroir');
   assert.ok(calls.filter(x=>x.action==='application').every(x=>x.view==='home'));
   assert.equal(calls.filter(x=>x.action==='application').length,1);
   assert.equal(calls.some(x=>/projects-(?:save|order|email|delete)/.test(x.action)),false);
   await page.goto(origin+'/neobath-anima-configurateur.html?studioView=atelier&pilot=1',{waitUntil:'domcontentloaded'});
   await button('Nouveau projet').waitFor();
   assert.ok(!page.url().includes('pilot=1'));
   assert.equal(calls.filter(x=>x.action==='application').at(-1).view,'home');
   console.log(name, 'Pura:',pura,'Ribelle:',ribelle,'plans/vasques:',basins,'miroirs:',mirrors);
   await context.close();
   
 }
 for(const mode of ['denied','public']){
   const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
   page.setDefaultTimeout(9000);
   const calls=await prepare(page,{mode});
   await page.goto(origin+'/neobath-anima-configurateur.html',{waitUntil:'domcontentloaded'});
   await page.locator('#anima-private-shell .private-actions').waitFor();
   if(mode==='public'){
    assert.equal(calls.length,0);
    assert.match(await page.locator('#anima-access-status').textContent(),/compte autorisé/);
   } else {
    assert.equal(calls.length,1);
    assert.equal(await page.locator('#anima-access-status').textContent(),'Accès de test refusé.');
   }
   assert.equal(await page.locator('#anima-private-host iframe').count(),0);
   await context.close();
 }
 console.log('Anonymous and refused access remain locked.');
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
